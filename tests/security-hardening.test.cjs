const assert = require("node:assert/strict");
const fs = require("node:fs");

const api = fs.readFileSync("supabase/functions/erekon-api/index.ts", "utf8");
const migration = fs.readFileSync("supabase/migrations/20261215080000_security_hardening.sql", "utf8");
const hosting = fs.readFileSync("render.yaml", "utf8");
const backup = fs.readFileSync(".github/workflows/database-backup.yml", "utf8");

for (const [label, pattern] of [
  ["absolute session lifetime", /SESSION_MAX_AGE_HOURS\s*=\s*12/],
  ["session creation timestamp validation", /created_at.*SESSION_MAX_AGE_HOURS/s],
  ["password change uses atomic database RPC", /db\.rpc\("erekon_change_password"/],
  ["PBKDF2 work factor 600,000", /PASSWORD_ITERATIONS\s*=\s*600000/],
  ["legacy password hash upgrade", /Upgrade legacy password hashes after successful verification/],
  ["request size checked before JSON parsing", /MAX_REQUEST_BYTES[\s\S]*?reader\.read\(\)[\s\S]*?JSON\.parse/],
  ["trusted edge IP is keyed before storage", /keyedIpHash\("erekon-login-ip:" \+ ipAddress\)/],
  ["IP rate-limit RPCs", /erekon_login_ip_check[\s\S]*?erekon_login_ip_failure[\s\S]*?erekon_login_ip_success/],
]) assert.match(api, pattern, label + " must be implemented");

assert.match(migration, /erekon_login_ip_attempts/);
assert.match(migration, /attempts \+ 1 >= 30/);
assert.match(migration, /password_iterations >= 120000/);
assert.match(migration, /revoke all on function public\.erekon_login_ip_failure\(text\) from public, anon, authenticated/);
for (const header of ["Strict-Transport-Security", "X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy", "Permissions-Policy", "Content-Security-Policy"]) {
  assert.ok(hosting.includes("name: " + header), header + " must be configured for Render");
}
assert.ok(hosting.includes("frame-ancestors 'none'"));
assert.ok(backup.includes("secrets.SUPABASE_DB_PASSWORD"));
assert.ok(!backup.includes("secrets.SUPABASE_DB_URL"));
assert.ok(backup.includes("secrets.BACKUP_ENCRYPTION_PASSPHRASE"));
assert.ok(backup.includes("--cipher-algo AES256"));
assert.ok(backup.includes("retention-days: 90"));
assert.ok(backup.includes('cron: "0 17 * * *"'));

const submitHandler = api.slice(
  api.indexOf('case "operatorSubmitReconciliation":'),
  api.indexOf('case "adminGetAuditLog":')
);
assert.match(submitHandler, /if \(user\.role !== "operator"\) fail\(/,
  "only Operator may submit reconciliation for verification");
assert.doesNotMatch(
  fs.readFileSync("index.html", "utf8"),
  /<p class="login-subtitle">\s*\.\s*<\/p>/,
  "login page must not render the stray subtitle dot"
);
const passkeySource = fs.readFileSync("supabase/functions/erekon-passkey/index.ts", "utf8");
assert.match(passkeySource, /user\.role !== "admin"/,
  "Passkey registration and login must remain Admin-only");
assert.match(passkeySource, /requireUserVerification: true/,
  "Passkey must require user verification");
assert.match(passkeySource, /expectedOrigin: APP_ORIGIN/,
  "Passkey must validate the expected origin");
assert.match(passkeySource, /expectedRPID: RP_ID/,
  "Passkey must validate the relying-party ID");
process.stdout.write("OK: session, password, request-size, IP throttle, hosting headers and encrypted-backup checks passed.\n");
