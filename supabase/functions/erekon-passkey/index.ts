import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  generateAuthenticationOptions,
  verifyAuthenticationResponse,
} from "jsr:@simplewebauthn/server@13.2.0";

const URL = Deno.env.get("SUPABASE_URL")!;
const KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const APP_ORIGIN = "https://e-rekon-bmd-preview.onrender.com";
const RP_ID = "e-rekon-bmd-preview.onrender.com";
const RP_NAME = "Sikayangan";
const db = createClient(URL, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
const enc = new TextEncoder();

function b64u(bytes: Uint8Array): string {
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function unb64u(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(normalized + "=".repeat((4 - normalized.length % 4) % 4));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}
function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": APP_ORIGIN,
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  }});
}
function fail(message: string, status = 400): never {
  throw Object.assign(new Error(message), { status });
}
async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(value));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function requireAdmin(token: unknown) {
  if (typeof token !== "string" || token.length < 40 || token.length > 200) fail("Sesi tidak berlaku. Silakan login kembali.", 401);
  const tokenHash = await sha256(token);
  const { data: session, error } = await db.from("erekon_sessions")
    .select("user_id,created_at,expires_at").eq("token_hash", tokenHash).maybeSingle();
  if (error || !session || new Date(session.expires_at).getTime() <= Date.now() ||
      Date.now() - new Date(session.created_at).getTime() > 12 * 3600000) fail("Sesi berakhir. Silakan login kembali.", 401);
  const { data: user, error: userError } = await db.from("erekon_users")
    .select("id,display_name,username,role,active,must_change_password")
    .eq("id", session.user_id).eq("active", true).maybeSingle();
  if (userError || !user) fail("Akun tidak aktif. Silakan login kembali.", 401);
  if (user.role !== "admin") fail("Fitur Passkey hanya untuk administrator.", 403);
  if (user.must_change_password) fail("Ganti password sebelum mendaftarkan Passkey.", 403);
  return { user, tokenHash };
}
async function consumeChallenge(challenge: unknown, type: "registration" | "authentication") {
  if (typeof challenge !== "string" || challenge.length < 20 || challenge.length > 200) fail("Tantangan autentikasi tidak valid.");
  const now = new Date().toISOString();
  const { data, error } = await db.from("erekon_passkey_challenges")
    .update({ consumed_at: now })
    .eq("challenge", challenge).eq("challenge_type", type)
    .is("consumed_at", null).gt("expires_at", now)
    .select("challenge,user_id,session_token_hash,expected_origin,expected_rp_id").maybeSingle();
  if (error || !data) fail("Tantangan sudah digunakan atau kedaluwarsa. Silakan ulangi.", 401);
  if (data.expected_origin !== APP_ORIGIN || data.expected_rp_id !== RP_ID) fail("Konfigurasi autentikasi tidak cocok.", 401);
  return data;
}
async function saveChallenge(challenge: string, type: "registration" | "authentication", userId: string | null, tokenHash: string | null) {
  await db.from("erekon_passkey_challenges").delete().lt("expires_at", new Date().toISOString());
  const { error } = await db.from("erekon_passkey_challenges").insert({
    challenge, challenge_type: type, user_id: userId, session_token_hash: tokenHash,
    expected_origin: APP_ORIGIN, expected_rp_id: RP_ID,
    expires_at: new Date(Date.now() + 5 * 60 * 1000).toISOString(),
  });
  if (error) fail("Tantangan Passkey gagal disimpan. Coba kembali.", 500);
}
async function checkIp(ipKey: string) {
  if (!ipKey) return;
  const { data, error } = await db.rpc("erekon_login_ip_check", { p_ip_key: ipKey });
  if (error) fail("Layanan autentikasi sementara tidak tersedia.", 503);
  if (data?.blocked) fail("Terlalu banyak percobaan autentikasi. Coba kembali setelah 15 menit.", 429);
}
async function audit(user: Record<string, unknown> | null, action: string, detail: string) {
  await db.from("erekon_audit_logs").insert({
    user_id: user?.id ?? null, display_name: user?.display_name ?? "Tidak dikenal",
    username: user?.username ?? null, action, module: "auth", detail: detail.slice(0, 500),
  });
}
async function createSession(user: Record<string, unknown>) {
  const raw = b64u(crypto.getRandomValues(new Uint8Array(48)));
  const tokenHash = await sha256(raw);
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  const { error } = await db.from("erekon_sessions").insert({
    token_hash: tokenHash, user_id: user.id, expires_at: expiresAt,
  });
  if (error) fail("Sesi login gagal dibuat. Silakan coba kembali.", 500);
  await db.from("erekon_users").update({ last_login_at: new Date().toISOString() }).eq("id", user.id);
  await audit(user, "login", "Login Admin menggunakan Passkey");
  return {
    ok: true, token: raw,
    user: { id: user.id, name: user.display_name, username: user.username, role: user.role,
      active: user.active, mustChangePassword: user.must_change_password },
    mustChangePassword: false, expiresInMinutes: 30,
  };
}

async function handle(body: Record<string, unknown>, ipKey: string) {
  const action = String(body.action || "");
  if (action === "registrationOptions") {
    const auth = await requireAdmin(body.token);
    const { data: existing, error } = await db.from("erekon_admin_passkeys")
      .select("credential_id,transports").eq("user_id", auth.user.id);
    if (error) fail("Data Passkey tidak dapat dibaca.", 500);
    const options = await generateRegistrationOptions({
      rpName: RP_NAME, rpID: RP_ID,
      userID: enc.encode(String(auth.user.id)),
      userName: String(auth.user.username),
      userDisplayName: String(auth.user.display_name),
      attestationType: "none",
      excludeCredentials: (existing || []).map((row) => ({
        id: row.credential_id, transports: row.transports,
      })),
      authenticatorSelection: {
        residentKey: "required", userVerification: "required",
        authenticatorAttachment: "platform",
      },
      supportedAlgorithmIDs: [-7, -257],
    });
    await saveChallenge(options.challenge, "registration", String(auth.user.id), auth.tokenHash);
    return { ok: true, options };
  }
  if (action === "registrationVerify") {
    const auth = await requireAdmin(body.token);
    const challenge = await consumeChallenge(body.challenge, "registration");
    if (challenge.user_id !== auth.user.id || challenge.session_token_hash !== auth.tokenHash) fail("Sesi pendaftaran tidak cocok.", 403);
    if (!body.credential || typeof body.credential !== "object") fail("Respons Passkey tidak valid.");
    const verification = await verifyRegistrationResponse({
      response: body.credential as Parameters<typeof verifyRegistrationResponse>[0]["response"],
      expectedChallenge: String(body.challenge), expectedOrigin: APP_ORIGIN, expectedRPID: RP_ID,
      requireUserVerification: true,
    });
    if (!verification.verified || !verification.registrationInfo) fail("Verifikasi pendaftaran Passkey gagal.", 401);
    const info = verification.registrationInfo;
    const credential = info.credential;
    const { error } = await db.from("erekon_admin_passkeys").insert({
      user_id: auth.user.id, credential_id: credential.id,
      public_key: b64u(credential.publicKey), sign_count: credential.counter,
      transports: credential.transports || [], device_type: info.credentialDeviceType,
      backed_up: info.credentialBackedUp,
    });
    if (error) fail("Passkey tidak dapat disimpan. Periksa apakah kredensial sudah terdaftar.", 409);
    await audit(auth.user, "passkey_registered", "Passkey administrator didaftarkan");
    return { ok: true };
  }
  if (action === "authenticationOptions") {
    await checkIp(ipKey);
    const options = await generateAuthenticationOptions({ rpID: RP_ID, userVerification: "required" });
    await saveChallenge(options.challenge, "authentication", null, null);
    return { ok: true, options };
  }
  if (action === "authenticationVerify") {
    await checkIp(ipKey);
    if (!body.credential || typeof body.credential !== "object") fail("Respons Passkey tidak valid.");
    const credentialResponse = body.credential as Record<string, unknown>;
    const challenge = await consumeChallenge(body.challenge, "authentication");
    const credentialId = String(credentialResponse.id || "");
    if (!credentialId || credentialId.length > 1024) fail("Kredensial tidak valid.", 401);
    const { data: passkey, error } = await db.from("erekon_admin_passkeys")
      .select("*").eq("credential_id", credentialId).maybeSingle();
    if (error || !passkey) {
      if (ipKey) await db.rpc("erekon_login_ip_failure", { p_ip_key: ipKey });
      fail("Passkey tidak dikenali.", 401);
    }
    const { data: user, error: userError } = await db.from("erekon_users")
      .select("id,display_name,username,role,active,must_change_password")
      .eq("id", passkey.user_id).eq("active", true).maybeSingle();
    if (userError || !user || user.role !== "admin" || user.must_change_password) {
      if (ipKey) await db.rpc("erekon_login_ip_failure", { p_ip_key: ipKey });
      fail("Akun administrator tidak aktif atau tidak memenuhi syarat.", 403);
    }
    const verification = await verifyAuthenticationResponse({
      response: body.credential as Parameters<typeof verifyAuthenticationResponse>[0]["response"],
      expectedChallenge: String(body.challenge), expectedOrigin: APP_ORIGIN, expectedRPID: RP_ID,
      requireUserVerification: true,
      credential: {
        id: passkey.credential_id, publicKey: unb64u(passkey.public_key),
        counter: Number(passkey.sign_count) || 0, transports: passkey.transports || [],
      },
    });
    if (!verification.verified) {
      if (ipKey) await db.rpc("erekon_login_ip_failure", { p_ip_key: ipKey });
      fail("Verifikasi Passkey gagal.", 401);
    }
    const { error: updateError } = await db.from("erekon_admin_passkeys")
      .update({ sign_count: verification.authenticationInfo.newCounter, last_used_at: new Date().toISOString() })
      .eq("id", passkey.id);
    if (updateError) fail("Status Passkey gagal diperbarui. Login dibatalkan.", 500);
    if (ipKey) await db.rpc("erekon_login_ip_success", { p_ip_key: ipKey });
    return await createSession(user);
  }
  fail("Aksi Passkey tidak dikenal.", 404);
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: {
    "Access-Control-Allow-Origin": APP_ORIGIN,
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS", "Vary": "Origin",
  }});
  if (req.method !== "POST") return json({ ok: false, message: "Metode tidak diizinkan." }, 405);
  if (origin !== APP_ORIGIN) return json({ ok: false, message: "Asal permintaan tidak diizinkan." }, 403);
  try {
    if (!URL || !KEY) fail("Konfigurasi backend belum lengkap.", 500);
    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) fail("Permintaan tidak valid.");
    const ip = req.headers.get("cf-connecting-ip") || "";
    const ipKey = ip ? await sha256("erekon-passkey-ip:" + ip + KEY) : "";
    return json(await handle(body as Record<string, unknown>, ipKey));
  } catch (error) {
    const status = Number((error as { status?: number }).status) || 500;
    const message = error instanceof Error ? error.message : "Terjadi kesalahan server.";
    return json({ ok: false, message }, status);
  }
});