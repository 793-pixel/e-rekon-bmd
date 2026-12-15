const assert = require("node:assert/strict");

const API = "https://cdctygruztogbklmjtne.supabase.co/functions/v1/erekon-api";
const headers = {
  "Origin": "https://cdctygruztogbklmjtne.supabase.co",
  "Referer": "https://cdctygruztogbklmjtne.supabase.co/storage/v1/object/public/erekon-preview/releases/b19fd7a0c4e5e9d2332380d52d3e4e196d06d4dc/index.html",
  "Content-Type": "application/json",
};

async function call(action, extra = {}) {
  const response = await fetch(API, {
    method: "POST",
    headers,
    body: JSON.stringify({ action, token: "invalid", ...extra }),
  });
  let body = {};
  try { body = await response.json(); } catch (_) {}
  return { status: response.status, body };
}

(async () => {
  const protectedActions = [
    "keepAlive",
    "changeOwnPassword",
    "initializeApplicationData",
    "adminGetAuditLog",
    "recordPrint",
    "loadApplicationData",
    "saveApplicationData",
    "adminClearSimda",
    "adminListUsers",
    "adminCreateOperator",
    "adminResetOperatorPassword",
    "adminSetOperatorActive",
  ];

  for (const action of protectedActions) {
    const result = await call(action);
    assert.equal(
      result.status,
      401,
      action + " must reject a missing/invalid session before performing any operation; got " +
        result.status + " " + JSON.stringify(result.body),
    );
  }

  const bootstrap = await call("bootstrapAdmin", { bootstrapSecret: "invalid-bootstrap-secret" });
  assert.equal(bootstrap.status, 403, "bootstrapAdmin must reject an invalid bootstrap secret");

  const logout = await call("logout");
  assert.equal(logout.status, 200, "logout should be safely idempotent without a valid token");

  process.stdout.write(
    "OK: " + protectedActions.length +
      " authenticated API actions reject invalid sessions; bootstrap rejects invalid secret; logout is idempotent.\\n",
  );
})().catch((error) => {
  process.stderr.write(String(error.stack || error) + "\\n");
  process.exitCode = 1;
});
