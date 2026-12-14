// E-REKON BMD — Supabase Edge API
// All privileged database access stays server-side. Never expose SUPABASE_SERVICE_ROLE_KEY.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const APP_ORIGIN = Deno.env.get("APP_ORIGIN") || "";
const PREVIEW_ORIGIN = "https://cdctygruztogbklmjtne.supabase.co";
const CDN_ORIGIN = "https://raw.githack.com";
const isAllowedOrigin = (origin: string | null) => !!origin && (origin === APP_ORIGIN || origin === PREVIEW_ORIGIN || origin === CDN_ORIGIN);
const SESSION_MINUTES = 30;
const PASSWORD_ITERATIONS = 120000;
const MAX_DATA_CHARS = 8 * 1024 * 1024;
const db = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const corsHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": isAllowedOrigin(origin) ? origin! : "null",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
  "Content-Type": "application/json; charset=utf-8",
});

function response(body: unknown, status = 200, origin: string | null = null) {
  return new Response(JSON.stringify(body), { status, headers: corsHeaders(origin) });
}
function fail(message: string, status = 400): never {
  throw Object.assign(new Error(message), { status });
}
function hex(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function sha256(value: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)));
}
function equalConstantTime(a: string, b: string): boolean {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}
// Compatible with the legacy Apps Script PBKDF2-HMAC-SHA256 hex format.
async function passwordHash(password: string, salt: string, iterations = PASSWORD_ITERATIONS): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({
    name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(salt), iterations,
  }, key, 256);
  return hex(bits);
}
function publicUser(user: Record<string, unknown>) {
  return {
    id: user.id, name: user.display_name, username: user.username, role: user.role,
    active: user.active, mustChangePassword: user.must_change_password,
    createdAt: user.created_at, lastLoginAt: user.last_login_at,
  };
}
async function audit(user: Record<string, unknown> | null, action: string, module: string, detail: string) {
  await db.from("erekon_audit_logs").insert({
    user_id: user?.id ?? null,
    display_name: user?.display_name ?? "Tidak dikenal",
    username: user?.username ?? null,
    action, module, detail: detail.slice(0, 500),
  });
}
async function session(token: string, allowPasswordChange = false) {
  if (!token || token.length < 40 || token.length > 200) fail("Sesi tidak berlaku. Silakan login kembali.", 401);
  const tokenHash = await sha256(token);
  const { data: record, error } = await db.from("erekon_sessions")
    .select("token_hash,user_id,expires_at")
    .eq("token_hash", tokenHash).maybeSingle();
  if (error || !record || new Date(record.expires_at).getTime() <= Date.now()) {
    if (record) await db.from("erekon_sessions").delete().eq("token_hash", tokenHash);
    fail("Sesi berakhir. Silakan login kembali.", 401);
  }
  const { data: user, error: userError } = await db.from("erekon_users")
    .select("*").eq("id", record.user_id).eq("active", true).maybeSingle();
  if (userError || !user) fail("Akun tidak aktif. Silakan login kembali.", 401);
  if (user.must_change_password && !allowPasswordChange) {
    fail("Password sementara wajib diganti sebelum menggunakan aplikasi.", 403);
  }
  const expiresAt = new Date(Date.now() + SESSION_MINUTES * 60000).toISOString();
  await db.from("erekon_sessions").update({ expires_at: expiresAt, last_seen_at: new Date().toISOString() })
    .eq("token_hash", tokenHash);
  return { user, tokenHash };
}
async function requireAdmin(token: string) {
  const auth = await session(token);
  if (auth.user.role !== "admin") fail("Akses khusus administrator.", 403);
  return auth;
}
function validatePassword(value: unknown): asserts value is string {
  if (typeof value !== "string" || value.length < 12 || value.length > 256) {
    fail("Password minimal 12 karakter dan maksimal 256 karakter.");
  }
}
function validateIdentity(name: unknown, username: unknown) {
  if (typeof name !== "string" || !name.trim() || name.trim().length > 100) fail("Nama pengguna wajib diisi (maksimal 100 karakter).");
  if (typeof username !== "string" || !/^[a-z0-9._-]{4,40}$/i.test(username.trim())) {
    fail("Username harus 4–40 karakter: huruf, angka, titik, garis bawah, atau tanda hubung.");
  }
}
async function newPasswordFields(password: string) {
  const saltBytes = crypto.getRandomValues(new Uint8Array(32));
  const salt = hex(saltBytes.buffer);
  return { password_salt: salt, password_hash: await passwordHash(password, salt), password_iterations: PASSWORD_ITERATIONS };
}
function validSnapshot(data: unknown): data is Record<string, unknown> {
  if (!data || typeof data !== "object" || Array.isArray(data)) return false;
  const d = data as Record<string, unknown>;
  if (!d.id || typeof d.id !== "object" || Array.isArray(d.id)) return false;
  if (!d.pj || typeof d.pj !== "object" || Array.isArray(d.pj) || !Array.isArray(d.skpd)) return false;
  if (d.dataSkpd !== undefined && (!d.dataSkpd || typeof d.dataSkpd !== "object" || Array.isArray(d.dataSkpd))) return false;
  if (d.simda !== undefined && (!d.simda || typeof d.simda !== "object" || Array.isArray(d.simda) ||
      ((d.simda as Record<string, unknown>).rows !== undefined && !Array.isArray((d.simda as Record<string, unknown>).rows)))) return false;
  const skpdRows = d.skpd as Array<Record<string, unknown>>;
  const scoped = d.dataSkpd as Record<string, unknown> | undefined;
  if (skpdRows.length && !scoped) return false;
  if (scoped && !skpdRows.every((row) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) return false;
    const entry = scoped[String(row.id)];
    return !!entry && typeof entry === "object" && !Array.isArray(entry);
  })) return false;

  const simdaObject = d.simda as Record<string, unknown> | undefined;
  const simdaRows = simdaObject && Array.isArray(simdaObject.rows)
    ? simdaObject.rows as Array<Record<string, unknown>>
    : [];
  if (simdaRows.length) {
    if (!skpdRows.length || simdaRows.length !== skpdRows.length) return false;
    const masterByCode = new Map<string, string>();
    for (const row of skpdRows) {
      if (!row || typeof row !== "object" || Array.isArray(row)) return false;
      masterByCode.set(String(row.kode ?? "").trim(), String(row.nama ?? "").trim());
    }
    const seenSimdaCodes = new Set<string>();
    for (const row of simdaRows) {
      if (!row || typeof row !== "object" || Array.isArray(row)) return false;
      const code = String(row.kode ?? "").trim();
      if (!code || seenSimdaCodes.has(code) || !masterByCode.has(code)) return false;
      if (String(row.nama_satker ?? "").trim() !== masterByCode.get(code)) return false;
      seenSimdaCodes.add(code);
    }
  }

  const ids = new Set<string>();
  const codes = new Set<string>();
  return (d.skpd as unknown[]).every((row) => {
    if (!row || typeof row !== "object" || Array.isArray(row)) return false;
    const skpd = row as Record<string, unknown>;
    if (!["string", "number"].includes(typeof skpd.id) ||
        String(skpd.id ?? "").trim() === "" ||
        typeof skpd.nama !== "string" || !String(skpd.nama).trim()) return false;
    const id = String(skpd.id).trim();
    const code = String(skpd.kode ?? "").trim();
    if (!code || ids.has(id) || codes.has(code)) return false;
    ids.add(id);
    codes.add(code);
    return true;
  });
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
function sameKeys(a: Record<string, unknown>, b: Record<string, unknown>): boolean {
  const ak = Object.keys(a).sort();
  const bk = Object.keys(b).sort();
  return sameJson(ak, bk);
}
// Operators may update operational mutations and the editable manager-balance fields,
// but cannot change master data, opening balances, SIMDA imports, official identities,
// or application-wide settings. The root legacy fields must remain aliases of the
// currently selected SKPD to prevent bypassing this per-SKPD rule.
function operatorSnapshotAllowed(previous: unknown, next: Record<string, unknown>): boolean {
  if (!validSnapshot(previous)) return false;
  const oldData = previous as Record<string, unknown>;
  const oldId = oldData.id as Record<string, unknown>;
  const newId = next.id as Record<string, unknown>;
  const oldScoped = oldData.dataSkpd as Record<string, Record<string, unknown>> | undefined;
  const newScoped = next.dataSkpd as Record<string, Record<string, unknown>> | undefined;
  if (!oldScoped || !newScoped || !sameKeys(oldScoped, newScoped)) return false;
  if (!oldId || !newId || !sameKeys(oldId, newId)) return false;

  for (const key of Object.keys(oldId)) {
    if (key !== "skpd" && !sameJson(oldId[key], newId[key])) return false;
  }
  const selectedId = String(newId.skpd ?? "");
  const selectedExists = (next.skpd as Array<Record<string, unknown>>)
    .some((row) => String(row.id) === selectedId);
  if (selectedId && !selectedExists) return false;
  if (!selectedId && (next.skpd as unknown[]).length > 0) return false;

  const allowedTop = new Set(["id", "dataSkpd", "awal", "peng", "ket", "mut", "cat"]);
  if (!sameKeys(oldData, next)) return false;
  for (const key of Object.keys(oldData)) {
    if (!allowedTop.has(key) && !sameJson(oldData[key], next[key])) return false;
  }

  const oldActive = oldScoped[selectedId];
  const newActive = newScoped[selectedId];
  if (!oldActive || !newActive) return false;
  for (const key of ["awal", "peng", "ket", "mut", "cat"]) {
    if (!sameJson(next[key], newActive[key])) return false;
  }

  // A transfer is one source transaction plus exactly one generated paired row
  // in its destination SKPD. Operators may change that counterpart, but nothing
  // else in another SKPD's scoped data.
  const transferIds = new Set<string>();
  const collectTransferIds = (scope: Record<string, unknown>) => {
    const mutations = scope.mut && typeof scope.mut === "object"
      ? scope.mut as Record<string, unknown> : {};
    for (const rows of Object.values(mutations)) {
      if (!Array.isArray(rows)) return false;
      for (const row of rows as Array<Record<string, unknown>>) {
        if (row && typeof row === "object" &&
            (row as Record<string, unknown>).transferRole === "OUT" &&
            (row as Record<string, unknown>).transferId) {
          transferIds.add(String((row as Record<string, unknown>).transferId));
        }
      }
    }
    return true;
  };
  if (!collectTransferIds(oldActive) || !collectTransferIds(newActive)) return false;

  const masterIds = new Set((next.skpd as Array<Record<string, unknown>>).map((row) => String(row.id)));
  const expectedBySkpd: Record<string, Record<string, unknown>[]> = {};
  const seenTransferIds = new Set<string>();
  const activeMutations = newActive.mut as Record<string, unknown>;
  if (!activeMutations || typeof activeMutations !== "object" || Array.isArray(activeMutations)) return false;
  for (const [moduleKey, value] of Object.entries(activeMutations)) {
    if (!Array.isArray(value)) return false;
    for (const raw of value) {
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
      const tx = raw as Record<string, unknown>;
      if (tx.paired === true && tx.transferRole === "IN") continue;
      if (!tx.transferId) {
        if (tx.transferRole === "OUT" || tx.transferRole === "IN") return false;
        continue;
      }
      const txId = String(tx.transferId);
      const destinationId = String(tx.toSkpdId ?? "");
      if (seenTransferIds.has(txId) || tx.transferRole !== "OUT" ||
          !destinationId || destinationId === selectedId || !masterIds.has(destinationId) ||
          !(Number(tx.k) > 0) || Number(tx.t || 0) !== 0) return false;
      seenTransferIds.add(txId);
      const expected = {
        id: String(tx.id ?? "") + "-IN",
        transferId: txId,
        transferRole: "IN",
        fromSkpdId: selectedId,
        tgl: tx.tgl,
        dok: tx.dok,
        ur: tx.ur,
        jns: "Transfer Masuk (Mutasi Antar-SKPD)",
        t: Number(tx.k),
        k: 0,
        desimal: tx.desimal,
        nilRaw: tx.nilRaw,
        paired: true,
      };
      if (!expectedBySkpd[destinationId]) expectedBySkpd[destinationId] = [];
      expectedBySkpd[destinationId].push(expected);
    }
  }

  for (const key of Object.keys(oldData)) {
    if (!["id", "dataSkpd", "awal", "peng", "ket", "mut", "cat"].includes(key)) continue;
    if (key !== "dataSkpd" && key !== "id" && key !== "mut" &&
        !sameJson(oldData[key], next[key])) return false;
  }

  for (const sid of Object.keys(oldScoped)) {
    const before = oldScoped[sid];
    const after = newScoped[sid];
    if (!after || typeof after !== "object" || !sameKeys(before, after)) return false;
    if (sid === selectedId) {
      for (const key of Object.keys(before)) {
        if (!["mut", "peng", "cat"].includes(key) && !sameJson(before[key], after[key])) return false;
      }
      const beforeActiveMut = before.mut as Record<string, unknown>;
      const afterActiveMut = after.mut as Record<string, unknown>;
      if (!beforeActiveMut || !afterActiveMut || typeof beforeActiveMut !== "object" ||
          typeof afterActiveMut !== "object" || Array.isArray(beforeActiveMut) ||
          Array.isArray(afterActiveMut) || !sameKeys(beforeActiveMut, afterActiveMut)) return false;
      for (const moduleKey of Object.keys(beforeActiveMut)) {
        const beforeRows = beforeActiveMut[moduleKey];
        const afterRows = afterActiveMut[moduleKey];
        if (!Array.isArray(beforeRows) || !Array.isArray(afterRows)) return false;
        const beforeIncoming = beforeRows.filter((row) =>
          !!row && typeof row === "object" &&
          ((row as Record<string, unknown>).paired === true ||
           (row as Record<string, unknown>).transferRole === "IN"));
        const afterIncoming = afterRows.filter((row) =>
          !!row && typeof row === "object" &&
          ((row as Record<string, unknown>).paired === true ||
           (row as Record<string, unknown>).transferRole === "IN"));
        if (!sameJson(beforeIncoming, afterIncoming)) return false;
      }
      continue;
    }

    for (const key of Object.keys(before)) {
      if (key !== "mut") {
        // Operators cannot edit another SKPD's balances or notes.
        if (!sameJson(before[key], after[key])) return false;
        continue;
      }
      const beforeMut = before.mut as Record<string, unknown>;
      const afterMut = after.mut as Record<string, unknown>;
      if (!beforeMut || !afterMut || typeof beforeMut !== "object" ||
          typeof afterMut !== "object" || Array.isArray(beforeMut) || Array.isArray(afterMut) ||
          !sameKeys(beforeMut, afterMut)) return false;
      for (const moduleKey of Object.keys(beforeMut)) {
        const beforeRows = beforeMut[moduleKey];
        const afterRows = afterMut[moduleKey];
        if (!Array.isArray(beforeRows) || !Array.isArray(afterRows)) return false;
        const unchangedBefore = beforeRows.filter((row) =>
          !row || typeof row !== "object" ||
          !(((row as Record<string, unknown>).paired === true ||
             (row as Record<string, unknown>).transferRole === "IN") &&
            transferIds.has(String((row as Record<string, unknown>).transferId ?? ""))));
        const unchangedAfter = afterRows.filter((row) =>
          !row || typeof row !== "object" ||
          !(((row as Record<string, unknown>).paired === true ||
             (row as Record<string, unknown>).transferRole === "IN") &&
            transferIds.has(String((row as Record<string, unknown>).transferId ?? ""))));
        if (!sameJson(unchangedBefore, unchangedAfter)) return false;
        const actualPairs = afterRows.filter((row) =>
          !!row && typeof row === "object" &&
          ((row as Record<string, unknown>).paired === true ||
           (row as Record<string, unknown>).transferRole === "IN") &&
          transferIds.has(String((row as Record<string, unknown>).transferId ?? "")));
        const expectedPairs = (expectedBySkpd[sid] || []).filter((row) =>
          String(row.id).endsWith("-IN") && String(row.transferId) &&
          String((activeMutations[moduleKey] as Array<Record<string, unknown>>)
            .find((tx) => String(tx.transferId ?? "") === String(row.transferId))?.id ?? "") + "-IN" === String(row.id));
        const sortPairs = (rows: unknown[]) => rows.slice().sort((a, b) =>
          String((a as Record<string, unknown>).transferId).localeCompare(String((b as Record<string, unknown>).transferId)));
        if (!sameJson(sortPairs(actualPairs), sortPairs(expectedPairs))) return false;
      }
    }
  }
  return true;
}
async function handle(action: string, input: Record<string, unknown>) {
  const token = typeof input.token === "string" ? input.token : "";
  switch (action) {
    case "login": {
      const username = String(input.username || "").trim().toLowerCase();
      const password = typeof input.password === "string" ? input.password : "";
      if (!/^[a-z0-9._-]{4,40}$/.test(username) || password.length > 256) fail("Username atau password tidak sesuai.", 401);
      const { data: throttle, error: throttleError } = await db.rpc("erekon_login_check", { p_username_key: username });
      if (throttleError) fail("Layanan autentikasi sementara tidak tersedia. Coba kembali.", 503);
      if (throttle?.blocked) fail("Terlalu banyak percobaan login. Coba kembali setelah 15 menit.", 429);
      const { data: user } = await db.from("erekon_users").select("*").eq("username", username).maybeSingle();
      const candidate = user
        ? await passwordHash(password, user.password_salt, user.password_iterations)
        : await passwordHash(password || "invalid-password-placeholder", "erekon-invalid-user-salt");
      if (!user || !user.active || !equalConstantTime(candidate, user.password_hash)) {
        const { error: failureError } = await db.rpc("erekon_login_failure", { p_username_key: username });
        await audit(user || null, "login_failed", "auth", "Percobaan login gagal");
        if (failureError) fail("Layanan autentikasi sementara tidak tersedia. Coba kembali.", 503);
        fail("Username atau password tidak sesuai.", 401);
      }
      const { error: successError } = await db.rpc("erekon_login_success", { p_username_key: username });
      if (successError) fail("Layanan autentikasi sementara tidak tersedia. Coba kembali.", 503);
      const rawToken = hex(crypto.getRandomValues(new Uint8Array(32)).buffer) + hex(crypto.getRandomValues(new Uint8Array(16)).buffer);
      const tokenHash = await sha256(rawToken);
      const expiresAt = new Date(Date.now() + SESSION_MINUTES * 60000).toISOString();
      const { error } = await db.from("erekon_sessions").insert({ token_hash: tokenHash, user_id: user.id, expires_at: expiresAt });
      if (error) fail("Sesi login gagal dibuat. Silakan coba kembali.", 500);
      await db.from("erekon_users").update({ last_login_at: new Date().toISOString() }).eq("id", user.id);
      await audit(user, "login", "auth", "Login berhasil");
      return { ok: true, token: rawToken, user: publicUser(user), mustChangePassword: !!user.must_change_password, expiresInMinutes: SESSION_MINUTES };
    }
    case "keepAlive": {
      const { user } = await session(token);
      return { ok: true, user: publicUser(user) };
    }
    case "logout": {
      if (token) {
        const tokenHash = await sha256(token);
        const { data: activeSession } = await db.from("erekon_sessions")
          .select("user_id").eq("token_hash", tokenHash).maybeSingle();
        if (activeSession) {
          const { data: logoutUser } = await db.from("erekon_users")
            .select("id,display_name,username").eq("id", activeSession.user_id).maybeSingle();
          await audit(logoutUser || null, "logout", "auth", "Logout berhasil");
        }
        await db.from("erekon_sessions").delete().eq("token_hash", tokenHash);
      }
      return { ok: true };
    }
    case "changeOwnPassword": {
      const { user } = await session(token, true);
      const oldPassword = typeof input.oldPassword === "string" ? input.oldPassword : "";
      const newPassword = input.newPassword;
      if (oldPassword.length > 256) fail("Password lama tidak sesuai.");
      const oldHash = await passwordHash(oldPassword, user.password_salt, user.password_iterations);
      if (!equalConstantTime(oldHash, user.password_hash)) fail("Password lama tidak sesuai.", 400);
      validatePassword(newPassword);
      const fields = await newPasswordFields(newPassword);
      const { error } = await db.from("erekon_users").update({ ...fields, must_change_password: false }).eq("id", user.id);
      if (error) fail("Password gagal diperbarui.", 500);
      await audit(user, "password_changed", "account", "Pengguna mengganti password sendiri");
      return { ok: true, user: publicUser({ ...user, must_change_password: false }) };
    }
    case "initializeApplicationData": {
      const { user: admin } = await requireAdmin(token);
      if (!validSnapshot(input.data)) fail("Struktur data awal aplikasi tidak valid.");
      const serialized = JSON.stringify(input.data);
      if (serialized.length > MAX_DATA_CHARS) fail("Ukuran data aplikasi melebihi batas 8 MB.");
      const { data: existing, error: readError } = await db.from("erekon_application_state")
        .select("revision").eq("singleton", true).maybeSingle();
      if (readError) fail("Status data aplikasi tidak dapat diperiksa.", 500);
      if (existing) fail("Data aplikasi sudah diinisialisasi. Penyimpanan awal ditolak agar data tidak tertimpa.", 409);
      const { error } = await db.from("erekon_application_state").insert({
        singleton: true, data: input.data, revision: 1, updated_by: admin.id,
      });
      if (error) fail("Data awal gagal disimpan. Periksa apakah administrator lain sudah menginisialisasi aplikasi.", 409);
      await audit(admin, "application_initialize", "application", "Snapshot awal aplikasi dibuat");
      return { ok: true, revision: 1 };
    }
    case "adminGetAuditLog": {
      await requireAdmin(token);
      const limit = Math.max(1, Math.min(Number(input.limit) || 100, 500));
      const { data, error } = await db.from("erekon_audit_logs")
        .select("occurred_at,display_name,username,action,module,detail")
        .order("occurred_at", { ascending: false }).limit(limit);
      if (error) fail("Audit aktivitas gagal dimuat.", 500);
      return (data || []).map((row) => ({
        at: row.occurred_at, name: row.display_name, username: row.username,
        action: row.action, module: row.module, detail: row.detail,
      }));
    }
    case "recordPrint": {
      const { user } = await session(token);
      const reportName = String(input.reportName || "Laporan").slice(0, 150);
      await audit(user, "print", "reports", "Mencetak: " + reportName);
      return { ok: true, printedBy: user.display_name };
    }
    case "loadApplicationData": {
      const { user } = await session(token);
      const { data: state, error } = await db.from("erekon_application_state").select("data,revision").eq("singleton", true).maybeSingle();
      if (error) fail("Data aplikasi gagal dimuat.", 500);
      if (!state) {
        if (user.role === "admin") return { data: null, revision: 0, user: publicUser(user) };
        fail("Data aplikasi belum diinisialisasi oleh administrator.", 404);
      }
      return { data: state.data, revision: Number(state.revision) || 0, user: publicUser(user) };
    }
    case "saveApplicationData": {
      const { user } = await session(token);
      if (!validSnapshot(input.data)) fail("Struktur data aplikasi tidak lengkap atau tidak valid.");
      const serialized = JSON.stringify(input.data);
      if (serialized.length > MAX_DATA_CHARS) fail("Ukuran data aplikasi melebihi batas 8 MB.");
      const expected = Number(input.expectedRevision);
      if (!Number.isSafeInteger(expected) || expected < 0) fail("Nomor revisi data tidak valid.");
      // The first administrator save may create the singleton state directly from
      // the complete snapshot currently held by the app. Never initialize from a
      // blank/default payload and never overwrite an existing state.
      if (user.role === "admin" && expected === 0) {
        const { data: existing, error: readError } = await db.from("erekon_application_state")
          .select("revision").eq("singleton", true).maybeSingle();
        if (readError) fail("Status data aplikasi tidak dapat diperiksa sebelum penyimpanan.", 500);
        if (!existing) {
          const { data: created, error: insertError } = await db.from("erekon_application_state")
            .insert({ singleton: true, data: input.data, revision: 1, updated_by: user.id })
            .select("revision,updated_at").single();
          if (!insertError && created) {
            await audit(user, "application_initialize", "application", "Snapshot awal aplikasi dibuat melalui penyimpanan administrator");
            return { ok: true, revision: Number(created.revision), savedAt: created.updated_at, initialized: true };
          }
          // A concurrent first save may win the singleton insert. Let the normal
          // revision check below report the conflict; do not replace that snapshot.
          if (insertError?.code !== "23505") {
            fail(insertError?.message || "Snapshot awal aplikasi gagal disimpan.", 409);
          }
        }
      }
      if (user.role === "operator") {
        const { data: current, error: currentError } = await db.from("erekon_application_state")
          .select("data,revision").eq("singleton", true).maybeSingle();
        if (currentError || !current) fail("Data aplikasi tidak dapat diperiksa sebelum penyimpanan.", 500);
        if (Number(current.revision) !== expected) {
          fail("Data aplikasi telah diperbarui pengguna lain. Muat ulang sebelum menyimpan.", 409);
        }
        if (!operatorSnapshotAllowed(current.data, input.data as Record<string, unknown>)) {
          fail("Operator hanya dapat mengubah mutasi dan saldo akhir yang diizinkan. Master SKPD, saldo awal, SIMDA, identitas resmi, dan pengaturan aplikasi hanya dapat diubah administrator.", 403);
        }
      }
      const { data: result, error } = await db.rpc("erekon_save_application_data", {
        p_actor_user_id: user.id, p_next_data: input.data, p_expected_revision: expected,
      });
      if (error) fail(error.message || "Data gagal disimpan.", 409);
      return result;
    }
    case "adminClearSimda": {
      const { user: admin } = await requireAdmin(token);
      const expected = Number(input.expectedRevision);
      if (!Number.isSafeInteger(expected) || expected < 0) fail("Nomor revisi data tidak valid.");
      const { data: state, error: readError } = await db.from("erekon_application_state")
        .select("data,revision").eq("singleton", true).maybeSingle();
      if (readError || !state) fail("Data aplikasi tidak dapat diperiksa sebelum menghapus SIMDA.", 500);
      if (Number(state.revision) !== expected) {
        fail("Data aplikasi telah diperbarui pengguna lain. Muat ulang sebelum menghapus SIMDA.", 409);
      }
      const currentData = state.data as Record<string, unknown>;
      const currentSimda = currentData.simda && typeof currentData.simda === "object"
        ? currentData.simda as Record<string, unknown>
        : {};
      const masterSkpd = Array.isArray(currentData.skpd)
        ? currentData.skpd as Array<Record<string, unknown>>
        : [];
      const identityRows = masterSkpd.map((skpd) => ({
        masterOnly: true,
        kode: skpd.kode,
        nama_satker: skpd.nama,
        tanah: 0, peralatan_mesin: 0, gedung_bangunan: 0,
        jalan_irigasi_jaringan: 0, aset_tetap_lainnya: 0,
        konstruksi_dalam_pengerjaan: 0, jumlah: 0, aset_rb: 0,
        aset_tb: 0, sewa: 0, pinjam_pakai: 0, pdam: 0,
        jumlah_aset_lainnya: 0, keterangan: "",
      }));
      const nextData = {
        ...currentData,
        simda: { ...currentSimda, rows: identityRows, fileName: "", importedAt: null },
      };
      const { data: updated, error: updateError } = await db.from("erekon_application_state")
        .update({
          data: nextData,
          revision: expected + 1,
          updated_at: new Date().toISOString(),
          updated_by: admin.id,
        })
        .eq("singleton", true).eq("revision", expected)
        .select("revision").maybeSingle();
      if (updateError) fail("Data Saldo Akhir SIMDA gagal dihapus.", 500);
      if (!updated) fail("Data aplikasi berubah saat proses berlangsung. Muat ulang sebelum mencoba kembali.", 409);
      await audit(admin, "simda_cleared", "simda", "Administrator menghapus seluruh data Saldo Akhir SIMDA");
      return { ok: true, revision: Number(updated.revision), rows: identityRows };
    }
    case "adminListUsers": {
      await requireAdmin(token);
      const { data, error } = await db.from("erekon_users")
        .select("id,display_name,username,role,active,must_change_password,created_at,last_login_at")
        .order("created_at", { ascending: true });
      if (error) fail("Daftar pengguna gagal dimuat.", 500);
      return (data || []).map(publicUser);
    }
    case "adminCreateOperator": {
      const { user: admin } = await requireAdmin(token);
      validateIdentity(input.displayName, input.username);
      validatePassword(input.temporaryPassword);
      const username = String(input.username).trim().toLowerCase();
      const fields = await newPasswordFields(input.temporaryPassword);
      const { data: user, error } = await db.from("erekon_users").insert({
        display_name: String(input.displayName).trim(), username, role: "operator", active: true,
        ...fields, must_change_password: true,
      }).select("*").single();
      if (error) fail(error.code === "23505" ? "Username sudah digunakan." : "Akun operator gagal dibuat.", 409);
      await audit(admin, "user_created", "users", "Membuat akun operator: " + username);
      return { ok: true, user: publicUser(user) };
    }
    case "adminResetOperatorPassword": {
      const { user: admin } = await requireAdmin(token);
      validatePassword(input.temporaryPassword);
      const userId = String(input.userId || "");
      const fields = await newPasswordFields(input.temporaryPassword);
      const { data: user, error } = await db.from("erekon_users").update({
        ...fields, must_change_password: true,
      }).eq("id", userId).eq("role", "operator").select("id,username").maybeSingle();
      if (error || !user) fail("Akun operator tidak ditemukan atau gagal diperbarui.", 404);
      await db.from("erekon_sessions").delete().eq("user_id", userId);
      await audit(admin, "password_reset", "users", "Reset password operator: " + user.username);
      return { ok: true };
    }
    case "adminSetOperatorActive": {
      const { user: admin } = await requireAdmin(token);
      const userId = String(input.userId || "");
      const active = input.active === true;
      const { data: user, error } = await db.from("erekon_users").update({ active })
        .eq("id", userId).eq("role", "operator").select("*").maybeSingle();
      if (error || !user) fail("Akun operator tidak ditemukan.", 404);
      if (!active) await db.from("erekon_sessions").delete().eq("user_id", userId);
      await audit(admin, active ? "user_activated" : "user_deactivated", "users", user.username);
      return { ok: true, user: publicUser(user) };
    }
    case "bootstrapAdmin": {
      const secret = Deno.env.get("EREKON_BOOTSTRAP_SECRET") || "";
      if (!secret || !equalConstantTime(String(input.bootstrapSecret || ""), secret)) fail("Akses inisialisasi ditolak.", 403);
      const { count, error: countError } = await db.from("erekon_users").select("id", { count: "exact", head: true });
      if (countError) fail("Status inisialisasi tidak dapat diperiksa.", 500);
      if ((count || 0) > 0) fail("Administrator awal sudah pernah dibuat.", 409);
      validateIdentity(input.displayName, input.username);
      validatePassword(input.password);
      const fields = await newPasswordFields(input.password);
      const { data: user, error } = await db.from("erekon_users").insert({
        display_name: String(input.displayName).trim(), username: String(input.username).trim().toLowerCase(),
        role: "admin", active: true, ...fields, must_change_password: false,
      }).select("*").single();
      if (error) fail("Administrator awal gagal dibuat.", 500);
      await audit(user, "bootstrap_admin", "auth", "Administrator awal dibuat");
      return { ok: true, user: publicUser(user) };
    }
    default:
      fail("Aksi API tidak dikenal.", 404);
  }
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders(origin) });
  if (req.method !== "POST") return response({ ok: false, message: "Metode tidak diizinkan." }, 405, origin);
  if (!isAllowedOrigin(origin)) return response({ ok: false, message: "Asal permintaan tidak diizinkan." }, 403, origin);
  try {
    if (!SUPABASE_URL || !SERVICE_KEY) fail("Konfigurasi backend belum lengkap.", 500);
    const body = await req.json();
    if (!body || typeof body !== "object" || typeof body.action !== "string") fail("Permintaan tidak valid.");
    const result = await handle(body.action, body);
    return response(result, 200, origin);
  } catch (error) {
    const status = Number((error as { status?: number }).status) || 500;
    const message = error instanceof Error ? error.message : "Terjadi kesalahan server.";
    return response({ ok: false, message }, status, origin);
  }
});
