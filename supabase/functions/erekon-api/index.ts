// E-REKON BMD — Supabase Edge API
// All privileged database access stays server-side. Never expose SUPABASE_SERVICE_ROLE_KEY.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";
import { isAllowedOrigin, isAllowedRequestOrigin, operatorSnapshotAllowed, validSnapshot } from "./access-policy.ts";
import { trustedClientIp } from "./client-ip.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const APP_ORIGIN = Deno.env.get("APP_ORIGIN") || "https://793-pixel.github.io";
const PREVIEW_ORIGIN = "https://cdctygruztogbklmjtne.supabase.co";
const isAllowedOriginForApp = (origin: string | null) => isAllowedOrigin(origin, APP_ORIGIN, PREVIEW_ORIGIN);
const isAllowedRequestOriginForApp = (origin: string | null, referer: string | null) => isAllowedRequestOrigin(origin, referer, APP_ORIGIN, PREVIEW_ORIGIN);
const SESSION_MINUTES = 30;
const SESSION_MAX_AGE_HOURS = 12;
const PASSWORD_ITERATIONS = 600000;
const LEGACY_PASSWORD_ITERATIONS = 120000;
const MAX_DATA_CHARS = 8 * 1024 * 1024;
const MAX_REQUEST_BYTES = 9 * 1024 * 1024;
const db = createClient(SUPABASE_URL, SERVICE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const corsHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": isAllowedOriginForApp(origin) ? origin! : "null",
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
async function keyedIpHash(value: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw", new TextEncoder().encode(SERVICE_KEY),
    { name: "HMAC", hash: "SHA-256" }, false, ["sign"],
  );
  return hex(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value)));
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
    .select("token_hash,user_id,created_at,expires_at")
    .eq("token_hash", tokenHash).maybeSingle();
  if (error || !record || new Date(record.expires_at).getTime() <= Date.now() ||
      Date.now() - new Date(record.created_at).getTime() > SESSION_MAX_AGE_HOURS * 3600000) {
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
function normalizeFullName(value: string): string {
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("id-ID");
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

async function createReconciliationNotifications(eventKey: string, skpdId: string, period: string, eventType: string, title: string, message: string, note: string | null, actor: Record<string, unknown>, recipientUserIds: string[] = [], notifyAdmin = true) {
  const actorId = String(actor.id || "");
  const actorName = String(actor.display_name || actor.username || "Pengguna");
  if (notifyAdmin) {
    const { error: adminError } = await db.from("erekon_notifications").upsert({
      event_key: eventKey + ":admin", recipient_role: "admin", skpd_id: skpdId, period,
      event_type: eventType, title, message, note, actor_user_id: actorId || null, actor_name: actorName,
    }, { onConflict: "event_key", ignoreDuplicates: true });
    if (adminError) console.error("Admin notification insert failed:", adminError.message);
  }
  const { data: responsibility, error: responsibilityError } = await db.from("erekon_skpd_responsibilities")
    .select("eligible_operator_name_id,eligible:erekon_operator_eligible_names(id,full_name,claimed_by)")
    .eq("skpd_id", skpdId).maybeSingle();
  if (responsibilityError) console.error("SKPD responsibility lookup failed:", responsibilityError.message);
  const recipients = new Map<string, Record<string, string>>();
  for (const id of recipientUserIds) if (id && id !== actorId) recipients.set("user:" + id, { recipient_user_id: id });
  if (responsibility?.eligible) {
    const eligibleValue = responsibility.eligible as unknown;
    const eligible = (Array.isArray(eligibleValue) ? eligibleValue[0] : eligibleValue) as Record<string, unknown>;
    const claimedBy = String(eligible.claimed_by || "");
    if (claimedBy && claimedBy !== actorId) recipients.set("user:" + claimedBy, { recipient_user_id: claimedBy });
    else if (!claimedBy) recipients.set("eligible:" + String(eligible.id), { recipient_eligible_name_id: String(eligible.id) });
  }
  for (const [key, recipient] of recipients) {
    const { error } = await db.from("erekon_notifications").upsert({
      event_key: eventKey + ":" + key, recipient_role: "operator", ...recipient,
      skpd_id: skpdId, period, event_type: eventType, title, message, note,
      actor_user_id: actorId || null, actor_name: actorName,
    }, { onConflict: "event_key", ignoreDuplicates: true });
    if (error) console.error("Operator notification insert failed:", error.message);
  }
}


async function createGeneralNotification(
  eventKey: string, eventType: string, title: string, message: string,
  actor: Record<string, unknown> | null,
  recipients: Array<{ userId?: string; eligibleNameId?: string }> = [],
  skpdId: string | null = null,
  notifyAdmin = false,
) {
  const actorId = String(actor?.id || "");
  const actorName = String(actor?.display_name || actor?.username || "Sistem");
  const base = {
    skpd_id: skpdId, period: null, event_type: eventType, title, message, note: null,
    actor_user_id: actorId || null, actor_name: actorName,
  };
  if (notifyAdmin) {
    const { error: adminError } = await db.from("erekon_notifications").upsert({
      event_key: eventKey + ":admin", recipient_role: "admin", ...base,
    }, { onConflict: "event_key", ignoreDuplicates: true });
    if (adminError) console.error("Admin event notification insert failed:", adminError.message);
  }
  const unique = new Map<string, { recipient_user_id?: string; recipient_eligible_name_id?: string }>();
  for (const recipient of recipients) {
    if (recipient.userId) unique.set("user:" + recipient.userId, { recipient_user_id: recipient.userId });
    else if (recipient.eligibleNameId) unique.set("eligible:" + recipient.eligibleNameId, { recipient_eligible_name_id: recipient.eligibleNameId });
  }
  for (const [key, recipient] of unique) {
    const { error } = await db.from("erekon_notifications").upsert({
      event_key: eventKey + ":" + key, recipient_role: "operator", ...recipient, ...base,
    }, { onConflict: "event_key", ignoreDuplicates: true });
    if (error) console.error("Operator event notification insert failed:", error.message);
  }
}

async function operatorNotificationRecipient(eligibleNameId: string) {
  const { data, error } = await db.from("erekon_operator_eligible_names")
    .select("id,claimed_by").eq("id", eligibleNameId).maybeSingle();
  if (error || !data) return null;
  return data.claimed_by
    ? { userId: String(data.claimed_by) }
    : { eligibleNameId: String(data.id) };
}

async function listUserNotifications(user: Record<string, unknown>, limit: number) {
  const userId = String(user.id);
  let rows: Array<Record<string, unknown>> = [];
  if (user.role === "admin") {
    const { data, error } = await db.from("erekon_notifications").select("*")
      .eq("recipient_role", "admin").order("created_at", { ascending: false }).limit(limit);
    if (error) fail("Notifikasi gagal dimuat.", 500);
    rows = data || [];
  } else {
    const { data: eligible, error: eligibleError } = await db.from("erekon_operator_eligible_names")
      .select("id").eq("claimed_by", userId);
    if (eligibleError) fail("Identitas Operator gagal diperiksa.", 500);
    const ids = (eligible || []).map((x) => String(x.id));
    const results = await Promise.all([
      db.from("erekon_notifications").select("*").eq("recipient_role", "operator")
        .eq("recipient_user_id", userId).order("created_at", { ascending: false }).limit(limit),
      ...(ids.length ? [db.from("erekon_notifications").select("*").eq("recipient_role", "operator")
        .in("recipient_eligible_name_id", ids).order("created_at", { ascending: false }).limit(limit)] : []),
    ]);
    for (const result of results) {
      if (result.error) fail("Notifikasi Operator gagal dimuat.", 500);
      rows.push(...(result.data || []));
    }
    rows = Array.from(new Map(rows.map((row) => [String(row.id), row])).values())
      .sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, limit);
  }
  // Hide legacy activity/self-notifications that predate the quieter routing rules.
  // Keep the underlying notification and audit records intact for traceability.
  rows = rows.filter((row) =>
    !["reconciliation_work_started", "reconciliation_other_operator_work"].includes(String(row.event_type)) &&
    (!row.actor_user_id || String(row.actor_user_id) !== userId)
  );
  const ids = rows.map((row) => String(row.id));
  const readMap = new Set<string>();
  if (ids.length) {
    const { data: reads, error } = await db.from("erekon_notification_reads").select("notification_id")
      .eq("user_id", userId).in("notification_id", ids);
    if (error) fail("Status baca notifikasi gagal dimuat.", 500);
    for (const read of reads || []) readMap.add(String(read.notification_id));
  }
  return rows.map((row) => ({
    id: row.id, kind: row.event_type === "reconciliation_approved" || row.event_type === "operator_registration_approved" || row.event_type === "operator_account_activated" ? "success"
      : ["reconciliation_returned", "reconciliation_changed_after_submission", "operator_registration_rejected",
        "operator_password_reset", "operator_account_deactivated", "operator_account_deleted"].includes(String(row.event_type)) ? "warning" : "info",
    title: row.title, message: row.message, note: row.note || "",
    when: row.created_at, action: row.event_type, skpdId: row.skpd_id,
    period: row.period, actor: row.actor_name, isRead: readMap.has(String(row.id)),
  }));
}


function roundReconciliation4(value: unknown): number { return Number(Number(value || 0).toFixed(4)); }
function reconciliationDifferences(snapshot: Record<string, unknown>, skpdId: string) {
 const scope=((snapshot.dataSkpd||{}) as Record<string,Record<string,unknown>>)[skpdId]||{};
 const opening=(scope.awal||{}) as Record<string,unknown>,manual=(scope.peng||{}) as Record<string,unknown>,mut=(scope.mut||{}) as Record<string,unknown[]>;
 const skpds=Array.isArray(snapshot.skpd)?snapshot.skpd as Array<Record<string,unknown>>:[],skpd=skpds.find(x=>String(x.id)===skpdId);
 if(!skpd)fail("SKPD tidak ditemukan saat memeriksa selisih.");
 const simda=snapshot.simda&&typeof snapshot.simda==="object"?snapshot.simda as Record<string,unknown>:{};
 const simdaRows=Array.isArray(simda.rows)?simda.rows as Array<Record<string,unknown>>:[],simdaRow=simdaRows.find(x=>String(x.kode||"").trim()===String(skpd.kode||"").trim());
 const assets=["kib_a","kib_b","kib_c","kib_d","kib_e","kib_f","aset_tb"],keys=["persediaan",...assets,"aset_rb","aset_mp","akum_amortisasi_atb","akum_penyusutan_aset_lainnya"];
 const map:Record<string,string>={kib_a:"tanah",kib_b:"peralatan_mesin",kib_c:"gedung_bangunan",kib_d:"jalan_irigasi_jaringan",kib_e:"aset_tetap_lainnya",kib_f:"konstruksi_dalam_pengerjaan",aset_rb:"aset_rb",aset_tb:"aset_tb",akum_amortisasi_atb:"akum_amortisasi_atb",akum_penyusutan_aset_lainnya:"akum_penyusutan_aset_lainnya"};
 const labels:Record<string,string>={persediaan:"Persediaan",kib_a:"Tanah",kib_b:"Peralatan dan Mesin",kib_c:"Gedung dan Bangunan",kib_d:"Jalan, Irigasi dan Jaringan",kib_e:"Aset Tetap Lainnya",kib_f:"KDP",aset_rb:"Aset Rusak Berat",aset_mp:"Dimanfaatkan Pihak Lain",aset_tb:"Aset Tidak Berwujud",akum_amortisasi_atb:"Akumulasi Amortisasi ATB",akum_penyusutan_aset_lainnya:"Akumulasi Penyusutan Aset Lainnya"};
 const source=(k:string)=>Array.isArray(mut[k])?mut[k]:[];
 const rowsFor=(k:string)=>{
  const rows:Record<string,unknown>[]=source(k).filter(x=>x&&typeof x==="object") as Record<string,unknown>[];
  if(k==="aset_rb"||k==="aset_mp")for(const src of assets)for(const raw of source(src)){const x=raw as Record<string,unknown>;if(x&&String(x.to)===k)rows.push({t:x.k,k:0});}
  if(assets.includes(k)){
   for(const src of ["aset_rb","aset_mp"])for(const raw of source(src)){const x=raw as Record<string,unknown>;if(x&&String(x.to)===k)rows.push({t:x.k,k:0});}
   for(const src of assets)if(src!==k)for(const raw of source(src)){const x=raw as Record<string,unknown>;if(x&&x.internalReclass&&String(x.to)===k)rows.push({t:x.k,k:0});}
  }
  return rows;
 };
 const diffs:string[]=[];
 for(const k of keys){let add=0,less=0;for(const x of rowsFor(k)){add+=Number(x.t||0);less+=Number(x.k||0);}
  const end=roundReconciliation4(Number(opening[k]||0)+add-less);let compare=Number(manual[k]||0);
  if(k!=="persediaan"&&simdaRow&&simdaRow.masterOnly!==true){if(k==="aset_mp")compare=Number(simdaRow.sewa||0)+Number(simdaRow.pinjam_pakai||0)+Number(simdaRow.pdam||0);else if(map[k])compare=Number(simdaRow[map[k]]||0);}
  if(roundReconciliation4(end-compare)!==0)diffs.push(labels[k]||k);
 }
 return diffs;
}
async function operatorCanEditSkpd(_userId: string, skpdId: string): Promise<boolean> {
  // Every authenticated active Operator may help maintain any SKPD's operational
  // data. The snapshot policy still limits edits to the currently selected SKPD
  // and protects master data, opening balances, SIMDA, and application settings.
  // Group submission and group BAR upload remain separately owner-authorized.
  return String(skpdId || "").trim().length > 0;
}

async function loadReconciliationGroup(groupId: string) {
  const { data: group, error: groupError } = await db.from("erekon_reconciliation_groups")
    .select("id,name,active,operator_eligible_name_id").eq("id", groupId).eq("active", true).maybeSingle();
  if (groupError || !group) fail("Kelompok rekonsiliasi tidak ditemukan atau tidak aktif.", 404);
  const [{ data: members, error: memberError }, { data: eligible, error: eligibleError }] = await Promise.all([
    db.from("erekon_reconciliation_group_members").select("skpd_id").eq("group_id", groupId).order("skpd_id"),
    db.from("erekon_operator_eligible_names").select("claimed_by,full_name")
      .eq("id", String(group.operator_eligible_name_id || "")).maybeSingle(),
  ]);
  if (memberError || eligibleError || !members?.length) fail("Konfigurasi anggota atau penanggung jawab kelompok gagal dimuat.", 500);
  return { group, members: members.map(x => String(x.skpd_id)), ownerUserId: String(eligible?.claimed_by || ""), ownerName: String(eligible?.full_name || "") };
}
async function groupSnapshotFingerprint(snapshot: Record<string, unknown>, groupId: string, period: string, memberIds: string[]) {
  const identity = (snapshot.id || {}) as Record<string, unknown>;
  const dataSkpd = (snapshot.dataSkpd || {}) as Record<string, unknown>;
  const scopes = memberIds.slice().sort().map(skpdId => ({ skpdId, scope: dataSkpd[skpdId] || null }));
  return await sha256(JSON.stringify({ groupId, period, scopes,
    identity: { no: identity.no || "", tgl: identity.tgl || "", per: identity.per || "" } }));
}
function checkGroupMembers(snapshot: Record<string, unknown>, memberIds: string[]) {
  const skpdRows = Array.isArray(snapshot.skpd) ? snapshot.skpd as Array<Record<string, unknown>> : [];
  return memberIds.map(skpdId => {
    const skpd = skpdRows.find(row => String(row.id) === skpdId);
    if (!skpd) fail("Anggota kelompok tidak ditemukan dalam Master SKPD: " + skpdId, 404);
    const differences = reconciliationDifferences(snapshot, skpdId);
    return { skpdId, skpdName: String(skpd.nama || skpdId), differences, checkStatus: differences.length ? "selisih" : "sesuai" };
  });
}
async function canOperatorManageReconciliationBar(userId:string,row:Record<string,unknown>,skpdId:string){
 if(String(row.submitted_by||"")===userId)return true;
 const {data,error}=await db.from("erekon_skpd_responsibilities").select("eligible:erekon_operator_eligible_names(claimed_by)").eq("skpd_id",skpdId).maybeSingle();
 if(error)fail("Penanggung jawab SKPD gagal diperiksa.",500);
 const v=data?.eligible as unknown,x=(Array.isArray(v)?v[0]:v) as Record<string,unknown>|null;
 return !!x&&String(x.claimed_by||"")===userId;
}
async function barObjectPath(skpdId:string,period:string){
 const upper=period.toLocaleUpperCase("id-ID"),year=upper.match(/20\d{2}/)?.[0];if(!year)fail("Tahun pada periode rekonsiliasi tidak valid.");
 const folder=upper.includes("TAHUNAN")?"Rekon Tahunan":upper.includes("SEMESTER I")||upper.includes("SEMESTER 1")?"Rekon Smt 1":upper.includes("SEMESTER II")||upper.includes("SEMESTER 2")?"Rekon Smt 2":"";
 if(!folder)fail("Jenis periode BAR tidak dikenali.");
 const {data:state,error}=await db.from("erekon_application_state").select("data").eq("singleton",true).maybeSingle();
 if(error||!state)fail("Master SKPD gagal dibaca untuk penamaan dokumen BAR.",500);
 const skpdRows=Array.isArray((state.data as Record<string,unknown>)?.skpd)?(state.data as Record<string,unknown>).skpd as Array<Record<string,unknown>>:[];
 const skpdName=String(skpdRows.find(x=>String(x.id)===skpdId)?.nama||"").trim();
 if(!skpdName)fail("Nama SKPD tidak ditemukan di Master SKPD.",404);
 const safe=skpdName.replace(/[\\/:*?"<>|#%{}\[\]^\x00-\x1F]/g,"_").replace(/\s+/g," ").replace(/[. ]+$/g,"").slice(0,180);
 if(!safe)fail("Nama SKPD tidak valid untuk nama file BAR.");
 return year+"/"+folder+"/"+safe+".pdf";
}

async function groupBarObjectPath(groupId: string, period: string) {
 const upper=period.toLocaleUpperCase("id-ID"),year=upper.match(/20\d{2}/)?.[0];
 if(!year)fail("Tahun pada periode rekonsiliasi tidak valid.");
 const folder=upper.includes("TAHUNAN")?"Rekon Tahunan":upper.includes("SEMESTER I")||upper.includes("SEMESTER 1")?"Rekon Smt 1":upper.includes("SEMESTER II")||upper.includes("SEMESTER 2")?"Rekon Smt 2":"";
 if(!folder)fail("Jenis periode BAR tidak dikenali.");
 const {data:group,error}=await db.from("erekon_reconciliation_groups").select("name").eq("id",groupId).eq("active",true).maybeSingle();
 if(error||!group)fail("Kelompok rekonsiliasi tidak ditemukan.",404);
 const safe=String(group.name||"").replace(/[\\/:*?"<>|#%{}\[\]^\x00-\x1F]/g,"_").replace(/\s+/g," ").replace(/[. ]+$/g,"").slice(0,150);
 if(!safe)fail("Nama kelompok tidak valid untuk nama file BAR.");
 return year+"/"+folder+"/Kelompok - "+safe+".pdf";
}


async function handle(action: string, input: Record<string, unknown>, clientIpKey = "", registrationIpKey = "") {
  const token = typeof input.token === "string" ? input.token : "";
  switch (action) {
    case "login": {
      const username = String(input.username || "").trim().toLowerCase();
      const password = typeof input.password === "string" ? input.password : "";
      if (!/^[a-z0-9._-]{4,40}$/.test(username) || password.length > 256) fail("Username atau password tidak sesuai.", 401);
      const ipKey = clientIpKey;
      // Username and trusted-IP throttles are independent; check them in parallel.
      const usernameThrottlePromise = db.rpc("erekon_login_check", { p_username_key: username });
      const ipThrottlePromise = ipKey
        ? db.rpc("erekon_login_ip_check", { p_ip_key: ipKey })
        : Promise.resolve({ data: null, error: null });
      const [usernameThrottleResult, ipThrottleResult] = await Promise.all([
        usernameThrottlePromise, ipThrottlePromise,
      ]);
      if (usernameThrottleResult.error || ipThrottleResult.error) {
        fail("Layanan autentikasi sementara tidak tersedia. Coba kembali.", 503);
      }
      if (usernameThrottleResult.data?.blocked) {
        fail("Terlalu banyak percobaan login. Coba kembali setelah 15 menit.", 429);
      }
      if (ipThrottleResult.data?.blocked) {
        fail("Terlalu banyak percobaan login dari jaringan ini. Coba kembali setelah 15 menit.", 429);
      }
      const { data: user } = await db.from("erekon_users").select("*").eq("username", username).maybeSingle();
      const candidate = user
        ? await passwordHash(password, user.password_salt, user.password_iterations)
        : await passwordHash(password || "invalid-password-placeholder", "erekon-invalid-user-salt");
      if (!user || !user.active || !equalConstantTime(candidate, user.password_hash)) {
        const { error: failureError } = await db.rpc("erekon_login_failure", { p_username_key: username });
        const { error: ipFailureError } = ipKey
          ? await db.rpc("erekon_login_ip_failure", { p_ip_key: ipKey })
          : { error: null };
        await audit(user || null, "login_failed", "auth", "Percobaan login gagal");
        if (failureError || ipFailureError) fail("Layanan autentikasi sementara tidak tersedia. Coba kembali.", 503);
        fail("Username atau password tidak sesuai.", 401);
      }
      // Clear both independent throttle records concurrently after valid credentials.
      const [usernameSuccessResult, ipSuccessResult] = await Promise.all([
        db.rpc("erekon_login_success", { p_username_key: username }),
        ipKey
          ? db.rpc("erekon_login_ip_success", { p_ip_key: ipKey })
          : Promise.resolve({ error: null }),
      ]);
      if (usernameSuccessResult.error || ipSuccessResult.error) {
        fail("Layanan autentikasi sementara tidak tersedia. Coba kembali.", 503);
      }
      // Upgrade legacy password hashes after successful verification; existing accounts remain compatible.
      const storedIterations = Number(user.password_iterations) || LEGACY_PASSWORD_ITERATIONS;
      if (storedIterations < PASSWORD_ITERATIONS) {
        const upgraded = await newPasswordFields(password);
        const { error: rehashError } = await db.from("erekon_users").update(upgraded).eq("id", user.id);
        if (rehashError) console.warn("Password hash upgrade deferred:", rehashError.message);
      }
      const rawToken = hex(crypto.getRandomValues(new Uint8Array(32)).buffer) + hex(crypto.getRandomValues(new Uint8Array(16)).buffer);
      const tokenHash = await sha256(rawToken);
      const expiresAt = new Date(Date.now() + SESSION_MINUTES * 60000).toISOString();

      // Session creation and expired-session cleanup are independent.
      const [sessionInsert, cleanupResult] = await Promise.all([
        db.from("erekon_sessions").insert({ token_hash: tokenHash, user_id: user.id, expires_at: expiresAt }),
        db.from("erekon_sessions").delete().lte("expires_at", new Date().toISOString()),
      ]);
      if (sessionInsert.error) fail("Sesi login gagal dibuat. Silakan coba kembali.", 500);
      if (cleanupResult.error) console.warn("Expired session cleanup skipped:", cleanupResult.error.message);

      // Keep the login audit and last-login timestamp, without serial database waits.
      await Promise.all([
        db.from("erekon_users").update({ last_login_at: new Date().toISOString() }).eq("id", user.id),
        audit(user, "login", "auth", "Login berhasil"),
      ]);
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
      const { user, tokenHash } = await session(token, true);
      const oldPassword = typeof input.oldPassword === "string" ? input.oldPassword : "";
      const newPassword = input.newPassword;
      if (oldPassword.length > 256) fail("Password lama tidak sesuai.");
      const oldHash = await passwordHash(oldPassword, user.password_salt, user.password_iterations);
      if (!equalConstantTime(oldHash, user.password_hash)) fail("Password lama tidak sesuai.", 400);
      validatePassword(newPassword);
      const fields = await newPasswordFields(newPassword);
      const { error } = await db.rpc("erekon_change_password", {
        p_user_id: user.id,
        p_current_token_hash: tokenHash,
        p_password_salt: fields.password_salt,
        p_password_hash: fields.password_hash,
        p_password_iterations: fields.password_iterations,
      });
      if (error) fail("Password gagal diperbarui. Silakan coba kembali.", 500);
      await audit(user, "password_changed", "account", "Pengguna mengganti password; sesi lain dicabut");
      return { ok: true, otherSessionsRevoked: true, user: publicUser({ ...user, must_change_password: false }) };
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
    case "operatorGetMyGroupReconciliationStatuses": {
      const { user } = await session(token);
      if (user.role !== "operator") fail("Akses khusus operator.", 403);
      const period = String(input.period || "").trim();
      if (!period || period.length > 40) fail("Periode wajib dipilih.");
      const [{ data: eligibleRows, error: eligibleError }, { data: responsibilities, error: responsibilityError }] = await Promise.all([
        db.from("erekon_operator_eligible_names").select("id").eq("claimed_by", user.id),
        db.from("erekon_skpd_responsibilities").select("skpd_id,eligible:erekon_operator_eligible_names!inner(claimed_by)"),
      ]);
      if (eligibleError || responsibilityError) fail("Penugasan kelompok Operator gagal dimuat.", 500);
      const eligibleIds = new Set((eligibleRows || []).map(x => String(x.id)));
      const assignedMemberIds = new Set<string>();
      for (const row of responsibilities || []) {
        const rel = row.eligible as unknown, eligible = (Array.isArray(rel) ? rel[0] : rel) as Record<string, unknown> | null;
        if (eligible && String(eligible.claimed_by || "") === String(user.id)) assignedMemberIds.add(String(row.skpd_id));
      }
      const { data: groups, error: groupsError } = await db.from("erekon_reconciliation_groups")
        .select("id,name,operator_eligible_name_id").eq("active", true);
      if (groupsError) fail("Kelompok rekonsiliasi gagal dimuat.", 500);
      const ids = (groups || []).map(x => String(x.id));
      const { data: members, error: membersError } = ids.length
        ? await db.from("erekon_reconciliation_group_members").select("group_id,skpd_id").in("group_id", ids)
        : { data: [], error: null };
      if (membersError) fail("Anggota kelompok gagal dimuat.", 500);
      const visible = (groups || []).filter(group => eligibleIds.has(String(group.operator_eligible_name_id)) ||
        (members || []).some(m => String(m.group_id) === String(group.id) && assignedMemberIds.has(String(m.skpd_id))));
      const visibleIds = visible.map(g => String(g.id));
      const { data: statuses, error: statusError } = visibleIds.length
        ? await db.from("erekon_group_reconciliation_status").select("*").eq("period", period).in("group_id", visibleIds)
        : { data: [], error: null };
      if (statusError) fail("Status kelompok gagal dimuat.", 500);
      const stateResult = await db.from("erekon_application_state").select("data").eq("singleton", true).maybeSingle();
      if (stateResult.error || !stateResult.data) fail("Master SKPD gagal dimuat.", 500);
      const skpdRows = Array.isArray((stateResult.data.data as Record<string, unknown>).skpd)
        ? (stateResult.data.data as Record<string, unknown>).skpd as Array<Record<string, unknown>> : [];
      const byId = new Map(skpdRows.map(x => [String(x.id), x]));
      return { period, items: visible.map(group => {
        const groupMembers = (members || []).filter(m => String(m.group_id) === String(group.id)).map(m => ({
          id: String(m.skpd_id), name: String(byId.get(String(m.skpd_id))?.nama || m.skpd_id),
          canAssist: assignedMemberIds.has(String(m.skpd_id)),
        }));
        const status = (statuses || []).find(x => String(x.group_id) === String(group.id));
        return { id: String(group.id), name: String(group.name), isOwner: eligibleIds.has(String(group.operator_eligible_name_id)),
          members: groupMembers, status: String(status?.status || "belum_mulai"), barStatus: String(status?.bar_status || "belum_diunggah"),
          barFileName: status?.bar_file_name || null, barUploadedAt: status?.bar_uploaded_at || null, barNote: status?.bar_note || null,
          submittedAt: status?.submitted_at || null, note: status?.note || null };
      }) };
    }
    case "operatorSubmitGroupReconciliation": {
      const { user } = await session(token);
      if (user.role !== "operator") fail("Pengajuan kelompok hanya dapat dilakukan Operator.", 403);
      const groupId = String(input.groupId || "").trim(), period = String(input.period || "").trim();
      if (!groupId || !period || period.length > 40) fail("Kelompok dan periode wajib dipilih.");
      const groupInfo = await loadReconciliationGroup(groupId);
      if (!groupInfo.ownerUserId || groupInfo.ownerUserId !== String(user.id)) fail("Hanya penanggung jawab kelompok yang dapat mengajukan rekonsiliasi gabungan.", 403);
      const { data: state, error: stateError } = await db.from("erekon_application_state").select("data,revision").eq("singleton", true).maybeSingle();
      if (stateError || !state) fail("Data aplikasi belum tersedia.", 500);
      const snapshot = state.data as Record<string, unknown>, identity = (snapshot.id || {}) as Record<string, unknown>;
      const activePeriod = String(identity.per || "") + (String(identity.tgl || "").slice(0, 4) ? " " + String(identity.tgl).slice(0, 4) : "");
      if (activePeriod !== period) fail("Periode aktif aplikasi tidak sesuai dengan periode pengajuan.");
      const checks = checkGroupMembers(snapshot, groupInfo.members);
      const { data: current, error: currentError } = await db.from("erekon_group_reconciliation_status")
        .select("id,status,submitted_fingerprint").eq("group_id", groupId).eq("period", period).maybeSingle();
      if (currentError) fail("Status kelompok gagal diperiksa.", 500);
      const fingerprint = await groupSnapshotFingerprint(snapshot, groupId, period, groupInfo.members);
      if (current && ["menunggu_verifikasi","disetujui_menunggu_bar","selesai"].includes(String(current.status)) &&
          String(current.submitted_fingerprint || "") === fingerprint) fail("Rekonsiliasi kelompok sudah diajukan dengan data yang sama.", 409);
      const allMatch = checks.every(x => x.checkStatus === "sesuai");
      const { data: saved, error: saveError } = await db.from("erekon_group_reconciliation_status").upsert({
        group_id: groupId, period, status: allMatch ? "menunggu_verifikasi" : "dalam_proses",
        submitted_revision: Number(state.revision) || 0, submitted_fingerprint: fingerprint,
        submitted_by: user.id, submitted_at: new Date().toISOString(), verified_by: null, verified_at: null,
        note: allMatch ? null : "Masih terdapat selisih pada satu atau lebih anggota kelompok.",
        bar_object_path: null, bar_file_name: null, bar_file_size: null, bar_uploaded_by: null, bar_uploaded_at: null,
        bar_status: "belum_diunggah", bar_verified_by: null, bar_verified_at: null, bar_note: null,
        updated_at: new Date().toISOString(),
      }, { onConflict: "group_id,period" }).select("id").single();
      if (saveError || !saved) fail("Status pengajuan kelompok gagal disimpan.", 500);
      const { error: clearError } = await db.from("erekon_group_member_checks").delete().eq("group_status_id", saved.id);
      if (clearError) fail("Pemeriksaan lama kelompok gagal dibersihkan.", 500);
      const { error: checkError } = await db.from("erekon_group_member_checks").insert(checks.map(x => ({
        group_status_id: saved.id, group_id: groupId, skpd_id: x.skpdId, check_status: x.checkStatus,
        differences: x.differences, submitted_fingerprint: fingerprint, checked_at: new Date().toISOString(), note: null,
      })));
      if (checkError) fail("Rincian pemeriksaan anggota kelompok gagal disimpan.", 500);
      await audit(user, allMatch ? "group_reconciliation_submitted" : "group_reconciliation_blocked",
        "group_reconciliation", groupInfo.group.name + " · " + period + " · " + checks.filter(x => x.checkStatus === "selisih").length + " anggota berselisih");
      if (!allMatch) {
        const mismatch = checks.filter(x => x.checkStatus !== "sesuai").map(x => x.skpdName + ": " + x.differences.join(", "));
        fail("Pengajuan gabungan tertahan karena masih ada selisih: " + mismatch.slice(0, 4).join("; "), 409);
      }
      return { ok: true, status: "menunggu_verifikasi", groupId, checkedMembers: checks.length, combinedCheck: "sesuai" };
    }
    case "adminGetGroupReconciliationStatuses": {
      await requireAdmin(token);
      const period = String(input.period || "").trim();
      if (!period || period.length > 40) fail("Periode wajib dipilih.");
      const { data: groups, error: groupsError } = await db.from("erekon_reconciliation_groups")
        .select("id,name,operator_eligible_name_id").eq("active", true).order("name");
      if (groupsError) fail("Daftar kelompok gagal dimuat.", 500);
      const groupIds = (groups || []).map(x => String(x.id));
      const [{ data: members, error: membersError }, { data: statuses, error: statusesError }, { data: eligible, error: eligibleError }] = await Promise.all([
        db.from("erekon_reconciliation_group_members").select("group_id,skpd_id").in("group_id", groupIds),
        db.from("erekon_group_reconciliation_status").select("*").eq("period", period).in("group_id", groupIds),
        db.from("erekon_operator_eligible_names").select("id,full_name,claimed_by").in("id", (groups || []).map(x => String(x.operator_eligible_name_id)).filter(Boolean)),
      ]);
      if (membersError || statusesError || eligibleError) fail("Monitoring kelompok gagal dimuat.", 500);
      const statusIds = (statuses || []).map(x => String(x.id));
      const { data: checks, error: checksError } = statusIds.length
        ? await db.from("erekon_group_member_checks").select("*").in("group_status_id", statusIds)
        : { data: [], error: null };
      if (checksError) fail("Rincian pemeriksaan kelompok gagal dimuat.", 500);
      const state = await db.from("erekon_application_state").select("data").eq("singleton", true).maybeSingle();
      if (state.error || !state.data) fail("Master SKPD gagal dimuat.", 500);
      const skpdRows = Array.isArray((state.data.data as Record<string, unknown>).skpd)
        ? (state.data.data as Record<string, unknown>).skpd as Array<Record<string, unknown>> : [];
      const names = new Map(skpdRows.map(x => [String(x.id), String(x.nama || x.id)]));
      const eligibleById = new Map((eligible || []).map(x => [String(x.id), x]));
      return { period, items: (groups || []).map(group => {
        const status = (statuses || []).find(x => String(x.group_id) === String(group.id));
        const operator = eligibleById.get(String(group.operator_eligible_name_id));
        const groupMembers = (members || []).filter(m => String(m.group_id) === String(group.id)).map(m => ({
          skpdId: String(m.skpd_id), skpdName: names.get(String(m.skpd_id)) || String(m.skpd_id),
          check: (checks || []).find(c => String(c.group_id) === String(group.id) && String(c.skpd_id) === String(m.skpd_id)) || null,
        }));
        return { id: String(group.id), name: String(group.name), operatorName: String(operator?.full_name || "Belum ditetapkan"),
          operatorClaimed: !!operator?.claimed_by, status: String(status?.status || "belum_mulai"),
          submittedAt: status?.submitted_at || null, note: status?.note || null, barStatus: String(status?.bar_status || "belum_diunggah"),
          barFileName: status?.bar_file_name || null, barUploadedAt: status?.bar_uploaded_at || null, barNote: status?.bar_note || null,
          members: groupMembers };
      }) };
    }
    case "adminVerifyGroupReconciliation": {
      const { user: admin } = await requireAdmin(token);
      const groupId = String(input.groupId || "").trim(), period = String(input.period || "").trim();
      const decision = String(input.decision || ""), note = String(input.note || "").trim().slice(0, 1000);
      if (!groupId || !period || !["approve", "return"].includes(decision)) fail("Permintaan verifikasi kelompok tidak valid.");
      if (decision === "return" && !note) fail("Catatan perbaikan kelompok wajib diisi.");
      const groupInfo = await loadReconciliationGroup(groupId);
      const { data: current, error: currentError } = await db.from("erekon_group_reconciliation_status")
        .select("*").eq("group_id", groupId).eq("period", period).maybeSingle();
      if (currentError || !current || current.status !== "menunggu_verifikasi") fail("Pengajuan kelompok tidak ditemukan atau tidak lagi menunggu verifikasi.", 409);
      const state = await db.from("erekon_application_state").select("data").eq("singleton", true).maybeSingle();
      if (state.error || !state.data) fail("Data aplikasi tidak dapat diperiksa.", 500);
      const snapshot = state.data.data as Record<string, unknown>;
      const checks = checkGroupMembers(snapshot, groupInfo.members);
      const fingerprint = await groupSnapshotFingerprint(snapshot, groupId, period, groupInfo.members);
      if (String(current.submitted_fingerprint || "") !== fingerprint || checks.some(x => x.checkStatus !== "sesuai")) {
        await db.from("erekon_group_reconciliation_status").update({
          status: "dalam_proses", submitted_revision: null, submitted_fingerprint: null, submitted_by: null, submitted_at: null,
          verified_by: null, verified_at: null, note: "Data anggota berubah atau ditemukan selisih setelah pengajuan. Ajukan ulang setelah diperbaiki.",
          updated_at: new Date().toISOString(),
        }).eq("id", current.id);
        fail("Data anggota berubah atau terdapat selisih. Status kelompok dikembalikan ke Dalam Proses.", 409);
      }
      const nextStatus = decision === "approve" ? "disetujui_menunggu_bar" : "perlu_perbaikan";
      const { error: updateError } = await db.from("erekon_group_reconciliation_status").update({
        status: nextStatus, verified_by: admin.id, verified_at: new Date().toISOString(),
        note: decision === "return" ? note : null, updated_at: new Date().toISOString(),
      }).eq("id", current.id);
      if (updateError) fail("Hasil verifikasi kelompok gagal disimpan.", 500);
      await audit(admin, decision === "approve" ? "group_reconciliation_approved" : "group_reconciliation_returned",
        "group_reconciliation", groupInfo.group.name + " · " + period + (note ? " · " + note : ""));
      return { ok: true, status: nextStatus };
    }
    case "operatorSubmitReconciliation": {
      const { user } = await session(token);
      if (user.role !== "operator") fail("Pengajuan rekonsiliasi hanya dapat dilakukan oleh Operator.", 403);
      const skpdId = String(input.skpdId || "").trim();
      const period = String(input.period || "").trim();
      if (!skpdId || !period || period.length > 40) fail("SKPD dan periode wajib dipilih.");
      const { data: groupMembership, error: groupMembershipError } = await db.from("erekon_reconciliation_group_members").select("group_id").eq("skpd_id", skpdId).maybeSingle();
      if (groupMembershipError) fail("Keanggotaan kelompok gagal diperiksa.", 500);
      if (groupMembership) fail("SKPD ini merupakan anggota rekonsiliasi gabungan. Gunakan proses pengajuan kelompok, bukan pengajuan SKPD tunggal.", 409);
      const { data: state, error: stateError } = await db.from("erekon_application_state")
        .select("data,revision").eq("singleton", true).maybeSingle();
      if (stateError || !state) fail("Data aplikasi belum tersedia.", 500);
      const snapshot = state.data as Record<string, unknown>;
      const identity = snapshot.id as Record<string, unknown>;
      const skpdRows = Array.isArray(snapshot.skpd) ? snapshot.skpd as Array<Record<string, unknown>> : [];
      const activePeriod = String(identity.per || "") + (String(identity.tgl || "").slice(0, 4) ? " " + String(identity.tgl).slice(0, 4) : "");
      if (String(identity.skpd || "") !== skpdId || activePeriod !== period) {
        fail("Pilih SKPD dan periode yang aktif, lalu simpan perubahan sebelum mengajukan verifikasi.");
      }
      const skpd = skpdRows.find((row) => String(row.id) === skpdId);
      if (!skpd) fail("SKPD tidak ditemukan pada Master SKPD.");
      const differences = reconciliationDifferences(snapshot, skpdId);
      if (differences.length) fail("Pengajuan belum dapat dilakukan karena masih ada selisih dengan SIMDA: " + differences.slice(0,5).join(", ") + (differences.length>5 ? " dan " + (differences.length-5) + " akun lainnya." : "."),409);
      const submittedFingerprint = await sha256(JSON.stringify({
        skpdId, period,
        scope: ((snapshot.dataSkpd as Record<string, unknown>) || {})[skpdId] || null,
        identity: { no: identity.no || "", tgl: identity.tgl || "", per: identity.per || "" },
      }));
      const { data: current } = await db.from("erekon_reconciliation_status")
        .select("status,submitted_fingerprint").eq("skpd_id", skpdId).eq("period", period).maybeSingle();
      if (["menunggu_verifikasi","disetujui_menunggu_bar","menunggu_verifikasi_bar"].includes(String(current?.status||"")) && current?.submitted_fingerprint === submittedFingerprint) {
        fail("Rekonsiliasi sudah menunggu verifikasi administrator.");
      }
      if (current?.status === "selesai" && current.submitted_fingerprint === submittedFingerprint) {
        fail("Rekonsiliasi sudah disetujui. Lakukan perubahan data terlebih dahulu jika perlu mengajukan ulang.");
      }
      const { error } = await db.from("erekon_reconciliation_status").upsert({
        skpd_id: skpdId, period, status: "menunggu_verifikasi",
        submitted_revision: Number(state.revision) || 0,
        submitted_fingerprint: submittedFingerprint,
        submitted_by: user.id, submitted_at: new Date().toISOString(),
        verified_by: null, verified_at: null, note: null,
        bar_object_path: null, bar_file_name: null, bar_file_size: null, bar_uploaded_by: null, bar_uploaded_at: null,
        bar_status: "belum_diunggah", bar_verified_by: null, bar_verified_at: null, bar_note: null,
        updated_at: new Date().toISOString(),
      }, { onConflict: "skpd_id,period" });
      if (error) fail("Pengajuan verifikasi gagal disimpan.", 500);
      await audit(user, "reconciliation_submitted", "reconciliation", "Mengajukan verifikasi: " + String(skpd.nama) + " · " + period);
      await createReconciliationNotifications(
        "submitted:" + skpdId + ":" + period + ":" + Date.now(), skpdId, period,
        "reconciliation_submitted", "Pengajuan rekonsiliasi",
        String(skpd.nama) + " · " + period + " · diajukan oleh " + String(user.display_name),
        null, user, [],
      );
      return { ok: true, status: "menunggu_verifikasi" };
    }
    case "operatorGetOwnReconciliationStatus": {
      const { user } = await session(token);
      if (user.role !== "operator") fail("Akses khusus operator.", 403);
      const skpdId = String(input.skpdId || "").trim();
      const period = String(input.period || "").trim();
      if (!skpdId || !period || period.length > 40) fail("SKPD dan periode wajib dipilih.");
      const { data: state, error: stateError } = await db.from("erekon_application_state")
        .select("data").eq("singleton", true).maybeSingle();
      if (stateError || !state) fail("Data aplikasi belum tersedia.", 500);
      const snapshot = state.data as Record<string, unknown>;
      const skpdRows = Array.isArray(snapshot.skpd) ? snapshot.skpd as Array<Record<string, unknown>> : [];
      const skpd = skpdRows.find((row) => String(row.id) === skpdId);
      if (!skpd) fail("SKPD tidak ditemukan pada Master SKPD.", 404);
      const { data: row, error } = await db.from("erekon_reconciliation_status")
        .select("skpd_id,period,status,submitted_at,verified_at,note,submitted_fingerprint,bar_object_path,bar_file_name,bar_status,bar_uploaded_at,bar_verified_at")
        .eq("skpd_id", skpdId).eq("period", period).maybeSingle();
      if (error) fail("Notifikasi rekonsiliasi gagal dimuat.", 500);
      if (!row) return { skpd: { id: skpd.id, nama: skpd.nama }, status: "belum_mulai", period, note: null };
      const identity = snapshot.id as Record<string, unknown>;
      const fingerprint = await sha256(JSON.stringify({
        skpdId, period,
        scope: ((snapshot.dataSkpd as Record<string, unknown>) || {})[skpdId] || null,
        identity: { no: identity.no || "", tgl: identity.tgl || "", per: identity.per || "" },
      }));
      const changed = !!row.submitted_fingerprint && row.submitted_fingerprint !== fingerprint;
      const status = changed ? (["disetujui_menunggu_bar","menunggu_verifikasi_bar","selesai"].includes(String(row.status)) ? "perlu_perbaikan" : "dalam_proses") : row.status;
      return { skpd: { id: skpd.id, nama: skpd.nama }, ...row, status, period };
    }
    case "operatorGetAssignedReconciliationMonitoring": {
      const { user } = await session(token);
      if (user.role !== "operator") fail("Akses khusus operator.", 403);
      const period = String(input.period || "").trim();
      if (!period || period.length > 40) fail("Periode wajib dipilih.");
      const { data: responsibilities, error: responsibilityError } = await db.from("erekon_skpd_responsibilities").select("skpd_id,eligible:erekon_operator_eligible_names!inner(id,claimed_by)");
      if (responsibilityError) fail("Daftar SKPD yang menjadi tanggung jawab Operator gagal dimuat.", 500);
      const assignedIds = new Set<string>();
      for (const item of responsibilities || []) { const relation = item.eligible as unknown; const eligible = (Array.isArray(relation) ? relation[0] : relation) as Record<string, unknown> | null; if (eligible && String(eligible.claimed_by || "") === String(user.id)) assignedIds.add(String(item.skpd_id)); }
      const { data: state, error: stateError } = await db.from("erekon_application_state").select("data").eq("singleton", true).maybeSingle();
      if (stateError || !state) fail("Data aplikasi belum tersedia.", 500);
      const snapshot = state.data as Record<string, unknown>;
      const skpdRows = Array.isArray(snapshot.skpd) ? snapshot.skpd as Array<Record<string, unknown>> : [];
      const { data: groupMembers, error: groupMembersError } = await db.from("erekon_reconciliation_group_members").select("skpd_id");
      if (groupMembersError) fail("Daftar anggota kelompok gagal dimuat.", 500);
      const groupedIds = new Set((groupMembers || []).map(x => String(x.skpd_id)));
      const assignedSkpd = skpdRows.filter(row => assignedIds.has(String(row.id)) && !groupedIds.has(String(row.id)));
      if (!assignedSkpd.length) return { items: [], period };
      const ids = assignedSkpd.map(row => String(row.id));
      const { data: rows, error } = await db.from("erekon_reconciliation_status").select("skpd_id,period,status,submitted_at,verified_at,note,submitted_fingerprint,bar_object_path,bar_file_name,bar_file_size,bar_status,bar_uploaded_at,bar_verified_at,bar_note").eq("period", period).in("skpd_id", ids);
      if (error) fail("Status Monitoring Rekonsiliasi gagal dimuat.", 500);
      const statusById = new Map<string, Record<string, unknown>>();
      for (const row of rows || []) statusById.set(String(row.skpd_id), row as Record<string, unknown>);
      const identity = (snapshot.id || {}) as Record<string, unknown>;
      const items = await Promise.all(assignedSkpd.map(async skpd => {
        const skpdId = String(skpd.id), row = statusById.get(skpdId);
        if (!row) return { skpd: { id: skpd.id, kode: skpd.kode || "", nama: skpd.nama || "" }, status: "belum_mulai", progress: 0, period, hasBar: false, bar_status: "belum_diunggah" };
        const fingerprint = await sha256(JSON.stringify({ skpdId, period, scope: ((snapshot.dataSkpd as Record<string, unknown>) || {})[skpdId] || null, identity: { no: identity.no || "", tgl: identity.tgl || "", per: identity.per || "" } }));
        const changed = !!row.submitted_fingerprint && row.submitted_fingerprint !== fingerprint;
        const status = changed ? (["disetujui_menunggu_bar", "menunggu_verifikasi_bar", "selesai"].includes(String(row.status)) ? "perlu_perbaikan" : "dalam_proses") : String(row.status || "belum_mulai");
        const progress: Record<string, number> = { belum_mulai: 0, dalam_proses: 25, perlu_perbaikan: 50, menunggu_verifikasi: 75, disetujui_menunggu_bar: 75, menunggu_verifikasi_bar: 75, selesai: 100 };
        return { skpd: { id: skpd.id, kode: skpd.kode || "", nama: skpd.nama || "" }, status, progress: progress[status] ?? 25, period, submitted_at: row.submitted_at, verified_at: row.verified_at, note: row.note, hasBar: !!row.bar_object_path, bar_file_name: row.bar_file_name, bar_file_size: row.bar_file_size, bar_status: row.bar_status, bar_uploaded_at: row.bar_uploaded_at, bar_verified_at: row.bar_verified_at, bar_note: row.bar_note };
      }));
      return { items, period };
    }
    case "operatorGetOwnReconciliationStatuses": {
      const { user } = await session(token);
      if (user.role !== "operator") fail("Akses khusus operator.", 403);
      const period = String(input.period || "").trim();
      if (!period || period.length > 40) fail("Periode wajib dipilih.");
      const { data: state, error: stateError } = await db.from("erekon_application_state")
        .select("data").eq("singleton", true).maybeSingle();
      if (stateError || !state) fail("Data aplikasi belum tersedia.", 500);
      const snapshot = state.data as Record<string, unknown>;
      const skpdRows = Array.isArray(snapshot.skpd) ? snapshot.skpd as Array<Record<string, unknown>> : [];
      const skpdById = new Map(skpdRows.map((row) => [String(row.id), row]));
      const { data: rows, error } = await db.from("erekon_reconciliation_status")
        .select("skpd_id,period,status,submitted_at,verified_at,note,submitted_fingerprint")
        .eq("period", period);
      if (error) fail("Riwayat notifikasi rekonsiliasi gagal dimuat.", 500);
      const identity = snapshot.id as Record<string, unknown>;
      const items = await Promise.all((rows || []).map(async (row) => {
        const skpdId = String(row.skpd_id);
        const skpd = skpdById.get(skpdId);
        if (!skpd) return null;
        const fingerprint = await sha256(JSON.stringify({
          skpdId, period,
          scope: ((snapshot.dataSkpd as Record<string, unknown>) || {})[skpdId] || null,
          identity: { no: identity.no || "", tgl: identity.tgl || "", per: identity.per || "" },
        }));
        const changed = !!row.submitted_fingerprint && row.submitted_fingerprint !== fingerprint;
        const status = changed ? "dalam_proses" : row.status;
        if (!["menunggu_verifikasi", "perlu_perbaikan", "selesai"].includes(status)) return null;
        return { skpd: { id: skpd.id, nama: skpd.nama }, ...row, status, period };
      }));
      return { items: items.filter(Boolean), period };
    }
    case "adminGetReconciliationStatuses": {
      await requireAdmin(token);
      const period = String(input.period || "").trim();
      if (!period || period.length > 40) fail("Periode wajib dipilih.");
      const [{ data: state, error: stateError }, { data: groupMembers, error: groupMembersError }, { data, error }] = await Promise.all([
        db.from("erekon_application_state").select("data,revision").eq("singleton", true).maybeSingle(),
        db.from("erekon_reconciliation_group_members").select("skpd_id"),
        db.from("erekon_reconciliation_status")
          .select("skpd_id,period,status,submitted_revision,submitted_fingerprint,submitted_at,submitted_by,verified_at,verified_by,note,bar_object_path,bar_file_name,bar_file_size,bar_uploaded_at,bar_status,bar_verified_at,bar_note")
          .eq("period", period),
      ]);
      if (stateError || !state) fail("Data aplikasi belum tersedia.", 500);
      if (groupMembersError) fail("Daftar anggota kelompok gagal dimuat.", 500);
      if (error) fail("Monitoring rekonsiliasi gagal dimuat. Pastikan migrasi workflow telah diterapkan.", 500);
      const snapshot = state.data as Record<string, unknown>;
      const skpd = Array.isArray(snapshot.skpd) ? snapshot.skpd : [];
      const groupedIds = new Set((groupMembers || []).map(x => String(x.skpd_id)));
      const ordinaryRows = (data || []).filter(row => !groupedIds.has(String(row.skpd_id)));
      const ordinarySkpd = (skpd as Array<Record<string, unknown>>).filter(row => !groupedIds.has(String(row.id)));
      const submittedIds = Array.from(new Set(ordinaryRows.map((row) => String(row.submitted_by || "")).filter(Boolean)));
      const operatorNames = new Map<string, string>();
      if (submittedIds.length) {
        const { data: operators, error: operatorsError } = await db.from("erekon_users")
          .select("id,display_name,role").in("id", submittedIds);
        if (operatorsError) fail("Nama operator monitoring gagal dimuat.", 500);
        for (const operator of operators || []) {
          if (operator.role === "operator") operatorNames.set(String(operator.id), String(operator.display_name || ""));
        }
      }
      const statuses = await Promise.all(ordinaryRows.map(async (row) => {
        const submittedFingerprint = String(row.submitted_fingerprint || "");
        let status = row.status;
        // Rows that have never been submitted cannot have changed-after-submission.
        // Skip cryptographic fingerprint work for these common dashboard rows.
        if (submittedFingerprint) {
          const skpdId = String(row.skpd_id);
          const identity = snapshot.id as Record<string, unknown>;
          const fingerprint = await sha256(JSON.stringify({
            skpdId, period,
            scope: ((snapshot.dataSkpd as Record<string, unknown>) || {})[skpdId] || null,
            identity: { no: identity.no || "", tgl: identity.tgl || "", per: identity.per || "" },
          }));
          if (submittedFingerprint !== fingerprint) {
            status = ["disetujui_menunggu_bar","menunggu_verifikasi_bar","selesai"].includes(String(row.status))
              ? "perlu_perbaikan" : "dalam_proses";
          }
        }
        return { ...row, operator_name: operatorNames.get(String(row.submitted_by || "")) || "", status };
      }));
      return { skpd: ordinarySkpd, statuses, revision: Number(state.revision) || 0 };
    }
    case "adminVerifyReconciliation": {
      const { user: admin } = await requireAdmin(token);
      const skpdId = String(input.skpdId || "").trim();
      const period = String(input.period || "").trim();
      const decision = String(input.decision || "");
      const note = String(input.note || "").trim().slice(0, 1000);
      if (!skpdId || !period || !["approve", "return"].includes(decision)) fail("Permintaan verifikasi tidak valid.");
      if (decision === "return" && !note) fail("Catatan perbaikan wajib diisi.");
      const { data: groupMember, error: groupMemberError } = await db.from("erekon_reconciliation_group_members").select("group_id").eq("skpd_id", skpdId).maybeSingle();
      if (groupMemberError) fail("Keanggotaan kelompok gagal diperiksa.", 500);
      if (groupMember) fail("SKPD ini diverifikasi melalui proses rekonsiliasi gabungan, bukan verifikasi SKPD tunggal.", 409);
      const { data: current, error: currentError } = await db.from("erekon_reconciliation_status")
        .select("*").eq("skpd_id", skpdId).eq("period", period).maybeSingle();
      if (currentError || !current || current.status !== "menunggu_verifikasi") fail("Pengajuan tidak ditemukan atau tidak lagi menunggu verifikasi.", 409);
      const { data: currentData, error: dataError } = await db.from("erekon_application_state")
        .select("data").eq("singleton", true).maybeSingle();
      if (dataError || !currentData) fail("Data aplikasi tidak dapat diperiksa.", 500);
      const snapshot = currentData.data as Record<string, unknown>;
      const identity = snapshot.id as Record<string, unknown>;
      const fingerprint = await sha256(JSON.stringify({
        skpdId, period,
        scope: ((snapshot.dataSkpd as Record<string, unknown>) || {})[skpdId] || null,
        identity: { no: identity.no || "", tgl: identity.tgl || "", per: identity.per || "" },
      }));
      if (!current.submitted_fingerprint || current.submitted_fingerprint !== fingerprint) {
        await db.from("erekon_reconciliation_status").update({
          status: "dalam_proses", submitted_revision: null, submitted_fingerprint: null,
          submitted_by: null, submitted_at: null, verified_by: null, verified_at: null,
          note: "Data berubah setelah diajukan. Operator perlu mengajukan ulang.", updated_at: new Date().toISOString(),
        }).eq("skpd_id", skpdId).eq("period", period);
        fail("Data SKPD telah berubah setelah diajukan. Status dikembalikan ke Dalam Proses.");
      }
      const nextStatus = decision === "approve" ? "disetujui_menunggu_bar" : "perlu_perbaikan";
      const { error } = await db.from("erekon_reconciliation_status").update({
        status: nextStatus, verified_by: admin.id, verified_at: new Date().toISOString(),
        note: decision === "return" ? note : null,
        bar_object_path: null, bar_file_name: null, bar_file_size: null, bar_uploaded_by: null, bar_uploaded_at: null,
        bar_status: "belum_diunggah", bar_verified_by: null, bar_verified_at: null, bar_note: null,
        updated_at: new Date().toISOString(),
      }).eq("skpd_id", skpdId).eq("period", period);
      if (error) fail("Hasil verifikasi gagal disimpan.", 500);
      await audit(admin, decision === "approve" ? "reconciliation_approved" : "reconciliation_returned",
        "reconciliation", (decision === "approve" ? "Menyetujui " : "Mengembalikan ") + skpdId + " · " + period + (note ? " · " + note : ""));
      const skpdRows = Array.isArray(snapshot.skpd) ? snapshot.skpd as Array<Record<string, unknown>> : [];
      const skpdName = String(skpdRows.find((row) => String(row.id) === skpdId)?.nama || skpdId);
      await createReconciliationNotifications(
        (decision === "approve" ? "approved:" : "returned:") + skpdId + ":" + period + ":" + Date.now(),
        skpdId, period, decision === "approve" ? "reconciliation_approved" : "reconciliation_returned",
        decision === "approve" ? "Rekonsiliasi disetujui" : "Pengajuan perlu diperbaiki",
        skpdName + " · " + period + (decision === "approve" ? " · disetujui oleh Admin" : " · dikembalikan oleh Admin"),
        decision === "return" ? note : null, admin, current.submitted_by ? [String(current.submitted_by)] : [], false,
      );
      return { ok: true, status: nextStatus };
    }

    case "operatorCreateGroupBarUpload": {
      const { user } = await session(token);
      if (user.role !== "operator") fail("Unggah BAR kelompok hanya dapat dilakukan Operator.", 403);
      const groupId=String(input.groupId||"").trim(),period=String(input.period||"").trim();
      const fileName=String(input.fileName||"").replace(/[\/\x00-\x1F]/g,"_").trim().slice(0,160);
      const fileSize=Number(input.fileSize||0);
      if(!groupId||!period||!fileName.toLowerCase().endsWith(".pdf")||!Number.isSafeInteger(fileSize)||fileSize<1||fileSize>=50000000)fail("BAR gabungan harus PDF dengan ukuran kurang dari 50 MB.");
      const group=await loadReconciliationGroup(groupId);
      if(!group.ownerUserId||group.ownerUserId!==String(user.id))fail("Hanya penanggung jawab kelompok yang dapat mengunggah BAR gabungan.",403);
      const {data:row,error}=await db.from("erekon_group_reconciliation_status").select("*").eq("group_id",groupId).eq("period",period).maybeSingle();
      if(error||!row||row.status!=="disetujui_menunggu_bar"||!["belum_diunggah","perlu_perbaikan"].includes(String(row.bar_status)))fail("BAR gabungan hanya dapat diunggah setelah hasil kelompok disetujui Admin atau dokumen sebelumnya diminta diperbaiki.",409);
      const path=await groupBarObjectPath(groupId,period),{data:signed,error:signedError}=await db.storage.from("erekon-pdf").createSignedUploadUrl(path,{upsert:true});
      if(signedError||!signed?.signedUrl)fail("Tautan unggah BAR gabungan gagal dibuat.",500);
      return {ok:true,signedUrl:signed.signedUrl,path,fileName};
    }
    case "operatorConfirmGroupBarUpload": {
      const { user } = await session(token);
      if (user.role !== "operator") fail("Konfirmasi unggah BAR kelompok hanya dapat dilakukan Operator.",403);
      const groupId=String(input.groupId||"").trim(),period=String(input.period||"").trim(),path=String(input.path||"");
      const fileName=String(input.fileName||"").replace(/[\/\x00-\x1F]/g,"_").trim().slice(0,160),fileSize=Number(input.fileSize||0);
      if(!groupId||!period||!fileName.toLowerCase().endsWith(".pdf")||!Number.isSafeInteger(fileSize)||fileSize<1||fileSize>=50000000)fail("Data BAR gabungan tidak valid. Ukuran harus kurang dari 50 MB.");
      const group=await loadReconciliationGroup(groupId);
      if(!group.ownerUserId||group.ownerUserId!==String(user.id))fail("Hanya penanggung jawab kelompok yang dapat mengonfirmasi BAR gabungan.",403);
      const expectedPath=await groupBarObjectPath(groupId,period);
      if(path!==expectedPath)fail("Lokasi file BAR gabungan tidak sesuai.");
      const {data:row,error}=await db.from("erekon_group_reconciliation_status").select("*").eq("group_id",groupId).eq("period",period).maybeSingle();
      if(error||!row||row.status!=="disetujui_menunggu_bar"||!["belum_diunggah","perlu_perbaikan"].includes(String(row.bar_status)))fail("Status kelompok tidak mengizinkan unggah BAR.",409);
      const folder=path.slice(0,path.lastIndexOf("/")),basename=path.slice(path.lastIndexOf("/")+1);
      const {data:objects,error:listError}=await db.storage.from("erekon-pdf").list(folder,{search:basename});
      const object=(objects||[]).find(x=>x.name===basename);
      if(listError||!object)fail("File BAR gabungan belum ditemukan di penyimpanan.",409);
      const storedSize=Number((object.metadata||{}).size||0),storedType=String((object.metadata||{}).mimetype||"");
      if(storedSize!==fileSize||storedSize>=50000000||(storedType&&!["application/pdf","application/octet-stream","application/x-pdf"].includes(storedType.toLowerCase())))fail("File BAR gabungan yang tersimpan tidak sesuai.",409);
      const {data:file,error:downloadError}=await db.storage.from("erekon-pdf").download(path);
      if(downloadError||!file)fail("File BAR gabungan gagal diperiksa.",409);
      const header=new Uint8Array(await file.slice(0,5).arrayBuffer());
      if(new TextDecoder().decode(header)!=="%PDF-")fail("File yang diunggah bukan PDF yang valid.",415);
      const {error:updateError}=await db.from("erekon_group_reconciliation_status").update({
        bar_object_path:path,bar_file_name:fileName,bar_file_size:storedSize,bar_uploaded_by:user.id,
        bar_uploaded_at:new Date().toISOString(),bar_status:"menunggu_verifikasi",bar_verified_by:null,bar_verified_at:null,bar_note:null,
        updated_at:new Date().toISOString(),
      }).eq("id",row.id);
      if(updateError)fail("BAR gabungan tersimpan tetapi status gagal diperbarui.",500);
      await audit(user,"group_reconciliation_bar_uploaded","group_reconciliation","Mengunggah BAR gabungan "+group.group.name+" · "+period+" · "+fileName);
      return {ok:true,status:"menunggu_verifikasi",fileName};
    }
    case "adminVerifyGroupBar": {
      const { user: admin } = await requireAdmin(token);
      const groupId=String(input.groupId||"").trim(),period=String(input.period||"").trim();
      const decision=String(input.decision||""),note=String(input.note||"").trim().slice(0,1000);
      if(!groupId||!period||!["approve","return"].includes(decision))fail("Permintaan verifikasi BAR gabungan tidak valid.");
      if(decision==="return"&&!note)fail("Catatan perbaikan BAR gabungan wajib diisi.");
      const group=await loadReconciliationGroup(groupId);
      const {data:row,error}=await db.from("erekon_group_reconciliation_status").select("*").eq("group_id",groupId).eq("period",period).maybeSingle();
      if(error||!row||row.status!=="disetujui_menunggu_bar"||row.bar_status!=="menunggu_verifikasi"||!row.bar_object_path)fail("BAR gabungan tidak ditemukan atau tidak lagi menunggu verifikasi.",409);
      const expectedPath=await groupBarObjectPath(groupId,period);
      if(String(row.bar_object_path)!==expectedPath)fail("Lokasi arsip BAR gabungan tidak valid.",409);
      const {data:file,error:downloadError}=await db.storage.from("erekon-pdf").download(expectedPath);
      if(downloadError||!file||file.size!==Number(row.bar_file_size||0)||file.size>=50000000)fail("Dokumen BAR gabungan gagal divalidasi.",409);
      const header=new Uint8Array(await file.slice(0,5).arrayBuffer());
      if(new TextDecoder().decode(header)!=="%PDF-")fail("Dokumen BAR gabungan bukan PDF yang valid.",415);
      const nextStatus=decision==="approve"?"selesai":"disetujui_menunggu_bar";
      const {error:updateError}=await db.from("erekon_group_reconciliation_status").update({
        status:nextStatus,bar_status:decision==="approve"?"disetujui":"perlu_perbaikan",
        bar_verified_by:admin.id,bar_verified_at:new Date().toISOString(),bar_note:decision==="return"?note:null,
        updated_at:new Date().toISOString(),
      }).eq("id",row.id);
      if(updateError)fail("Hasil verifikasi BAR gabungan gagal disimpan.",500);
      await audit(admin,decision==="approve"?"group_reconciliation_bar_approved":"group_reconciliation_bar_returned",
        "group_reconciliation",(decision==="approve"?"Mengesahkan ":"Meminta perbaikan ")+"BAR gabungan "+group.group.name+" · "+period+(note?" · "+note:""));
      return {ok:true,status:nextStatus};
    }
    case "operatorCreateBarUpload": {
      const {user}=await session(token);if(user.role!=="operator")fail("Unggah BAR hanya dapat dilakukan Operator.",403);
      const skpdId=String(input.skpdId||"").trim(),period=String(input.period||"").trim(),fileName=String(input.fileName||"").replace(/[\/\x00-\x1F]/g,"_").trim().slice(0,160);
      const fileSize=Number(input.fileSize||0),mimeType=String(input.mimeType||"");
      const barUploadChecks={hasSkpdId:!!skpdId,hasPeriod:!!period,fileNameLength:fileName.length,fileNameEndsPdf:fileName.toLowerCase().endsWith(".pdf"),rawFileSizeType:typeof input.fileSize,fileSize,fileSizeIsSafeInteger:Number.isSafeInteger(fileSize),fileSizeInRange:fileSize>=1&&fileSize<=52428800,mimeTypeLength:mimeType.length};const barUploadReason=!skpdId?"missing_skpd_id":!period?"missing_period":!barUploadChecks.fileNameEndsPdf?"invalid_pdf_filename":!barUploadChecks.fileSizeIsSafeInteger?"invalid_file_size_type":fileSize<1?"empty_file":fileSize>52428800?"file_over_50mb":null;console.warn("[BAR_UPLOAD_DIAG]",JSON.stringify({reason:barUploadReason,...barUploadChecks}));if(barUploadReason)fail("File BAR harus PDF dengan ukuran maksimal 50 MB.");
      const {data:groupMember,error:groupMemberError}=await db.from("erekon_reconciliation_group_members").select("group_id").eq("skpd_id",skpdId).maybeSingle();
      if(groupMemberError)fail("Keanggotaan kelompok gagal diperiksa.",500);
      if(groupMember)fail("BAR anggota kelompok harus diunggah sebagai satu BAR gabungan oleh penanggung jawab kelompok.",409);
      const {data:row,error}=await db.from("erekon_reconciliation_status").select("*").eq("skpd_id",skpdId).eq("period",period).maybeSingle();
      if(error||!row||row.status!=="disetujui_menunggu_bar"||!["belum_diunggah","perlu_perbaikan"].includes(String(row.bar_status)))fail("BAR hanya dapat diunggah setelah hasil rekonsiliasi disetujui Admin atau dokumen sebelumnya diminta diperbaiki.",409);
      if(!await canOperatorManageReconciliationBar(String(user.id),row,skpdId))fail("Akun Operator ini tidak berwenang mengunggah BAR untuk SKPD tersebut.",403);
      const path=await barObjectPath(skpdId,period),{data:signed,error:signedError}=await db.storage.from("erekon-pdf").createSignedUploadUrl(path,{upsert:true});
      if(signedError||!signed?.signedUrl)fail("Tautan unggah BAR gagal dibuat.",500);return {ok:true,signedUrl:signed.signedUrl,path,fileName};
    }
    case "operatorConfirmBarUpload": {
      const {user}=await session(token);if(user.role!=="operator")fail("Konfirmasi unggah BAR hanya dapat dilakukan Operator.",403);
      const skpdId=String(input.skpdId||"").trim(),period=String(input.period||"").trim(),path=String(input.path||""),fileName=String(input.fileName||"").replace(/[\/\x00-\x1F]/g,"_").trim().slice(0,160),fileSize=Number(input.fileSize||0);
      const expectedPath=await barObjectPath(skpdId,period),barConfirmChecks={pathMatches:path===expectedPath,path,expectedPath,fileName,fileNameEndsPdf:fileName.toLowerCase().endsWith(".pdf"),fileSize,fileSizeIsSafeInteger:Number.isSafeInteger(fileSize),fileSizeInRange:fileSize>=1&&fileSize<=52428800};
      const barConfirmReason=!barConfirmChecks.pathMatches?"path_mismatch":!barConfirmChecks.fileNameEndsPdf?"invalid_pdf_filename":!barConfirmChecks.fileSizeIsSafeInteger?"invalid_file_size_type":fileSize<1?"empty_file":fileSize>52428800?"file_over_50mb":null;
      console.warn("[BAR_CONFIRM_DIAG]",JSON.stringify({reason:barConfirmReason,...barConfirmChecks}));
      if(barConfirmReason)fail("Data dokumen BAR tidak valid.");
      const {data:groupMemberConfirm,error:groupMemberConfirmError}=await db.from("erekon_reconciliation_group_members").select("group_id").eq("skpd_id",skpdId).maybeSingle();
      if(groupMemberConfirmError)fail("Keanggotaan kelompok gagal diperiksa.",500);
      if(groupMemberConfirm)fail("BAR anggota kelompok harus dikonfirmasi melalui proses BAR gabungan.",409);
      const {data:row,error}=await db.from("erekon_reconciliation_status").select("*").eq("skpd_id",skpdId).eq("period",period).maybeSingle();
      if(error||!row||row.status!=="disetujui_menunggu_bar"||!["belum_diunggah","perlu_perbaikan"].includes(String(row.bar_status)))fail("Status SKPD tidak mengizinkan unggah BAR.",409);
      if(!await canOperatorManageReconciliationBar(String(user.id),row,skpdId))fail("Akun Operator ini tidak berwenang untuk SKPD tersebut.",403);
      const folder=path.slice(0,path.lastIndexOf("/")),basename=path.slice(path.lastIndexOf("/") + 1),{data:objects,error:listError}=await db.storage.from("erekon-pdf").list(folder,{search:basename});
      const object=(objects||[]).find(x=>x.name===basename);if(listError||!object)fail("File BAR belum ditemukan di penyimpanan. Coba unggah kembali.",409);
      const storedSize=Number((object.metadata||{}).size||0),storedType=String((object.metadata||{}).mimetype||"");if(storedSize!==fileSize||(storedType&&!["application/pdf","application/octet-stream","application/x-pdf"].includes(storedType.toLowerCase())))fail("File BAR yang tersimpan tidak sesuai dengan data unggahan.",409);
      const {error:updateError}=await db.from("erekon_reconciliation_status").update({status:"menunggu_verifikasi_bar",bar_object_path:path,bar_file_name:fileName,bar_file_size:storedSize,bar_uploaded_by:user.id,bar_uploaded_at:new Date().toISOString(),bar_status:"menunggu_verifikasi",bar_verified_by:null,bar_verified_at:null,bar_note:null,updated_at:new Date().toISOString()}).eq("skpd_id",skpdId).eq("period",period);
      if(updateError)fail("Dokumen BAR tersimpan, tetapi status unggahan gagal diperbarui. Hubungi Admin.",500);
      await audit(user,"reconciliation_bar_uploaded","reconciliation","Mengunggah BAR "+skpdId+" · "+period+" · "+fileName);
      await createReconciliationNotifications("bar-uploaded:"+skpdId+":"+period+":"+Date.now(),skpdId,period,"reconciliation_bar_uploaded","BAR menunggu verifikasi","Dokumen BAR untuk SKPD "+skpdId+" · "+period+" telah diunggah dan menunggu pemeriksaan Admin.",null,user,[],true);
      return {ok:true,status:"menunggu_verifikasi_bar",fileName};
    }
    case "operatorGetBarDownloadUrl":
    case "adminGetBarDownloadUrl": {
      fail("Akses dokumen BAR harus melalui layanan preview terautentikasi.", 410);
    }
    case "adminVerifyBar": {
      const {user:admin}=await requireAdmin(token),skpdId=String(input.skpdId||"").trim(),period=String(input.period||"").trim(),decision=String(input.decision||""),note=String(input.note||"").trim().slice(0,1000);
      if(!skpdId||!period||!["approve","return"].includes(decision))fail("Permintaan verifikasi BAR tidak valid.");if(decision==="return"&&!note)fail("Catatan perbaikan dokumen BAR wajib diisi.");
      const {data:groupMember,error:groupMemberError}=await db.from("erekon_reconciliation_group_members").select("group_id").eq("skpd_id",skpdId).maybeSingle();
      if(groupMemberError)fail("Keanggotaan kelompok gagal diperiksa.",500);
      if(groupMember)fail("BAR anggota kelompok diverifikasi sebagai satu BAR gabungan.",409);
      const {data:current,error:currentError}=await db.from("erekon_reconciliation_status").select("*").eq("skpd_id",skpdId).eq("period",period).maybeSingle();
      if(currentError||!current||current.status!=="menunggu_verifikasi_bar"||current.bar_status!=="menunggu_verifikasi"||!current.bar_object_path)fail("Dokumen BAR tidak ditemukan atau tidak lagi menunggu verifikasi.",409);
      const {data:currentData,error:dataError}=await db.from("erekon_application_state").select("data").eq("singleton",true).maybeSingle();if(dataError||!currentData)fail("Data aplikasi tidak dapat diperiksa.",500);
      const snapshot=currentData.data as Record<string,unknown>,identity=snapshot.id as Record<string,unknown>,fingerprint=await sha256(JSON.stringify({skpdId,period,scope:((snapshot.dataSkpd as Record<string,unknown>)||{})[skpdId]||null,identity:{no:identity.no||"",tgl:identity.tgl||"",per:identity.per||""}}));
      if(!current.submitted_fingerprint||current.submitted_fingerprint!==fingerprint){await db.from("erekon_reconciliation_status").update({status:"perlu_perbaikan",bar_status:"perlu_perbaikan",note:"Data berubah setelah persetujuan. Operator harus memperbaiki dan mengajukan ulang.",bar_note:"Dokumen BAR tidak dapat disahkan karena data rekonsiliasi telah berubah.",updated_at:new Date().toISOString()}).eq("skpd_id",skpdId).eq("period",period);fail("Data rekonsiliasi berubah setelah disetujui. Status dikembalikan ke Perlu Perbaikan.");}
      const approved=decision==="approve",next=approved?"selesai":"disetujui_menunggu_bar";
      const {error:updateError}=await db.from("erekon_reconciliation_status").update({status:next,bar_status:approved?"disetujui":"perlu_perbaikan",bar_verified_by:admin.id,bar_verified_at:new Date().toISOString(),bar_note:approved?null:note,note:approved?null:note,updated_at:new Date().toISOString()}).eq("skpd_id",skpdId).eq("period",period);
      if(updateError)fail("Verifikasi BAR gagal disimpan.",500);
      await audit(admin,approved?"reconciliation_bar_approved":"reconciliation_bar_returned","reconciliation",(approved?"Mengesahkan BAR ":"Meminta perbaikan BAR ")+skpdId+" · "+period+(note?" · "+note:""));
      const skpdRows=Array.isArray(snapshot.skpd)?snapshot.skpd as Array<Record<string,unknown>>:[],skpdName=String(skpdRows.find(x=>String(x.id)===skpdId)?.nama||skpdId);
      await createReconciliationNotifications((approved?"bar-approved:":"bar-returned:")+skpdId+":"+period+":"+Date.now(),skpdId,period,approved?"reconciliation_bar_approved":"reconciliation_bar_returned",approved?"BAR disahkan":"BAR perlu diperbaiki",skpdName+" · "+period+(approved?" · BAR disahkan Admin; rekon selesai":" · dokumen BAR perlu diperbaiki"),approved?null:note,admin,current.bar_uploaded_by?[String(current.bar_uploaded_by)]:[],false);
      return {ok:true,status:next};
    }
    case "adminGetReconciliationNotifications": {
      const { user } = await requireAdmin(token);
      const limit = Math.max(1, Math.min(Number(input.limit) || 100, 300));
      return await listUserNotifications(user, limit);
    }
    case "operatorGetNotifications": {
      const { user } = await session(token);
      if (user.role !== "operator") fail("Akses khusus operator.", 403);
      const limit = Math.max(1, Math.min(Number(input.limit) || 100, 300));
      return await listUserNotifications(user, limit);
    }
    case "markNotificationsRead": {
      const { user } = await session(token);
      const ids = Array.isArray(input.ids) ? input.ids.map(String).filter((id) => /^[0-9a-f-]{36}$/i.test(id)).slice(0, 300) : [];
      if (!ids.length) return { ok: true, marked: 0 };
      let query = db.from("erekon_notifications").select("id").in("id", ids);
      if (user.role === "admin") {
        query = query.eq("recipient_role", "admin");
      } else {
        const { data: eligible, error: eligibleError } = await db.from("erekon_operator_eligible_names")
          .select("id").eq("claimed_by", user.id);
        if (eligibleError) fail("Identitas Operator gagal diperiksa.", 500);
        const eligibleIds = (eligible || []).map((x) => String(x.id));
        const filters = ["recipient_user_id.eq." + String(user.id)];
        if (eligibleIds.length) filters.push("recipient_eligible_name_id.in.(" + eligibleIds.join(",") + ")");
        query = query.eq("recipient_role", "operator").or(filters.join(","));
      }
      const { data: allowed, error: allowedError } = await query;
      if (allowedError) fail("Akses notifikasi tidak dapat diverifikasi.", 500);
      const rows = (allowed || []).map((row) => ({ notification_id: row.id, user_id: user.id }));
      if (rows.length) {
        const { error } = await db.from("erekon_notification_reads").upsert(rows, { onConflict: "notification_id,user_id" });
        if (error) fail("Status baca notifikasi gagal disimpan.", 500);
      }
      return { ok: true, marked: rows.length };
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
      let operatorWorkflowChanged = false;
      let workflowStatusBefore: Record<string, unknown> | null = null;
      let snapshotBeforeAudit: Record<string, unknown> | null = null;
      if (user.role === "operator") {
        const { data: current, error: currentError } = await db.from("erekon_application_state")
          .select("data,revision").eq("singleton", true).maybeSingle();
        if (currentError || !current) fail("Data aplikasi tidak dapat diperiksa sebelum penyimpanan.", 500);
        if (Number(current.revision) !== expected) {
          fail("Data aplikasi telah diperbarui pengguna lain. Muat ulang sebelum menyimpan.", 409);
        }
        snapshotBeforeAudit = current.data as Record<string, unknown>;
        if (!operatorSnapshotAllowed(current.data, input.data as Record<string, unknown>)) {
          fail("Operator hanya dapat mengubah mutasi dan saldo akhir yang diizinkan. Master SKPD, saldo awal, SIMDA, identitas resmi, dan pengaturan aplikasi hanya dapat diubah administrator.", 403);
        }
        const before = current.data as Record<string, unknown>;
        const after = input.data as Record<string, unknown>;
        const activeId = String((after.id as Record<string, unknown>).skpd || "");
        if (!activeId || !(await operatorCanEditSkpd(String(user.id), activeId))) {
          fail("Anda tidak memiliki penugasan untuk mengelola SKPD ini.", 403);
        }
        const beforeScope = ((before.dataSkpd as Record<string, unknown>) || {})[activeId];
        const afterScope = ((after.dataSkpd as Record<string, unknown>) || {})[activeId];
        const beforeIdentity = before.id as Record<string, unknown>;
        const afterIdentity = after.id as Record<string, unknown>;
        operatorWorkflowChanged = JSON.stringify(beforeScope) !== JSON.stringify(afterScope) ||
          JSON.stringify(before.identitasBAR || {}) !== JSON.stringify(after.identitasBAR || {}) ||
          ["no", "tgl", "per"].some((key) => String(beforeIdentity[key] ?? "") !== String(afterIdentity[key] ?? ""));
        if (operatorWorkflowChanged && activeId) {
          const activePeriodBefore = String(afterIdentity.per || "") + (String(afterIdentity.tgl || "").slice(0, 4) ? " " + String(afterIdentity.tgl).slice(0, 4) : "");
          const { data: previousStatus } = await db.from("erekon_reconciliation_status")
            .select("status,submitted_by,submitted_at,submitted_fingerprint")
            .eq("skpd_id", activeId).eq("period", activePeriodBefore).maybeSingle();
          workflowStatusBefore = previousStatus as Record<string, unknown> | null;
        }
      }
      if (user.role === "admin" && expected > 0) {
        const { data: currentForAudit, error: auditReadError } = await db.from("erekon_application_state")
          .select("data,revision").eq("singleton", true).maybeSingle();
        if (auditReadError) fail("Data aplikasi gagal diperiksa sebelum pencatatan audit.", 500);
        if (currentForAudit && Number(currentForAudit.revision) === expected) snapshotBeforeAudit = currentForAudit.data as Record<string, unknown>;
      }
      const { data: result, error } = await db.rpc("erekon_save_application_data", {
        p_actor_user_id: user.id, p_next_data: input.data, p_expected_revision: expected,
      });
      if (error) fail(error.message || "Data gagal disimpan.", 409);
      if (snapshotBeforeAudit) {
        const beforeMap = snapshotBeforeAudit.identitasBAR && typeof snapshotBeforeAudit.identitasBAR === "object" ? snapshotBeforeAudit.identitasBAR as Record<string, Record<string, unknown>> : {};
        const afterSnapshot = input.data as Record<string, unknown>;
        const afterMap = afterSnapshot.identitasBAR && typeof afterSnapshot.identitasBAR === "object" ? afterSnapshot.identitasBAR as Record<string, Record<string, unknown>> : {};
        const changedScopes = new Set([...Object.keys(beforeMap), ...Object.keys(afterMap)]);
        const skpdRows = Array.isArray(afterSnapshot.skpd) ? afterSnapshot.skpd as Array<Record<string, unknown>> : [];
        for (const scopeKey of changedScopes) {
          if (JSON.stringify(beforeMap[scopeKey] || null) === JSON.stringify(afterMap[scopeKey] || null)) continue;
          const splitAt = scopeKey.indexOf("::"), skpdId = splitAt >= 0 ? scopeKey.slice(0, splitAt) : scopeKey;
          const period = splitAt >= 0 ? scopeKey.slice(splitAt + 2) : "Periode tidak diketahui";
          const skpdName = String(skpdRows.find((row) => String(row.id) === skpdId)?.nama || skpdId);
          const beforeRoles = beforeMap[scopeKey] || {}, afterRoles = afterMap[scopeKey] || {};
          const roleNames: Record<string, string> = { kepalaSkpd:"Kepala SKPD", pengurusPengguna:"Pengurus Barang Pengguna", pengurusPengelola:"Pengurus Barang Pengelola", kepalaBkad:"Kepala BKAD" };
          const changedRoles = [...new Set([...Object.keys(beforeRoles), ...Object.keys(afterRoles)])]
            .filter((role) => JSON.stringify(beforeRoles[role] || null) !== JSON.stringify(afterRoles[role] || null))
            .map((role) => roleNames[role] || role);
          await audit(user, "bar_identity_updated", "identitas_bar", "Identitas BAR disesuaikan · " + skpdName + " · " + period + " · " + (changedRoles.join(", ") || "identitas pejabat"));
        }
      }
      if (user.role === "operator" && operatorWorkflowChanged) {
        const savedData = input.data as Record<string, unknown>;
        const savedIdentity = savedData.id as Record<string, unknown>;
        const activeSkpd = String(savedIdentity.skpd || "");
        const activePeriod = String(savedIdentity.per || "") + (String(savedIdentity.tgl || "").slice(0, 4) ? " " + String(savedIdentity.tgl).slice(0, 4) : "");
        if (activeSkpd && activePeriod) {
          const { data: membership, error: membershipError } = await db.from("erekon_reconciliation_group_members")
            .select("group_id").eq("skpd_id", activeSkpd).maybeSingle();
          if (membershipError) fail("Status kelompok rekonsiliasi gagal diperiksa.", 500);
          const skpdName = String((savedData.skpd as Array<Record<string, unknown>>).find((row) => String(row.id) === activeSkpd)?.nama || activeSkpd);
          if (membership?.group_id) {
            const groupId = String(membership.group_id);
            const { data: previousGroupStatus, error: previousGroupStatusError } = await db.from("erekon_group_reconciliation_status")
              .select("status").eq("group_id", groupId).eq("period", activePeriod).maybeSingle();
            if (previousGroupStatusError) fail("Status rekonsiliasi kelompok gagal diperiksa.", 500);
            const wasSubmitted = !!previousGroupStatus && !["belum_mulai", "dalam_proses"].includes(String(previousGroupStatus.status));
            const nextGroupStatus = wasSubmitted ? "perlu_perbaikan" : "dalam_proses";
            const { error: groupStatusError } = await db.from("erekon_group_reconciliation_status").upsert({
              group_id: groupId, period: activePeriod, status: nextGroupStatus,
              submitted_revision: null, submitted_fingerprint: null, submitted_by: null, submitted_at: null,
              verified_by: null, verified_at: null,
              note: wasSubmitted ? "Data anggota berubah setelah pengajuan. Kelompok perlu diperiksa dan diajukan ulang." : null,
              bar_object_path: null, bar_file_name: null, bar_file_size: null, bar_uploaded_by: null, bar_uploaded_at: null,
              bar_status: "belum_diunggah", bar_verified_by: null, bar_verified_at: null, bar_note: null,
              updated_at: new Date().toISOString(),
            }, { onConflict: "group_id,period" });
            if (groupStatusError) console.error("Group reconciliation status update failed:", groupStatusError.message);
            const { data: groupStatus } = await db.from("erekon_group_reconciliation_status")
              .select("id").eq("group_id", groupId).eq("period", activePeriod).maybeSingle();
            if (groupStatus?.id) await db.from("erekon_group_member_checks").delete().eq("group_status_id", groupStatus.id);
          } else {
            const { error: workflowError } = await db.from("erekon_reconciliation_status").upsert({
              skpd_id: activeSkpd, period: activePeriod, status: "dalam_proses",
              submitted_revision: null, submitted_fingerprint: null, submitted_by: null, submitted_at: null,
              verified_by: null, verified_at: null, note: null, updated_at: new Date().toISOString(),
            }, { onConflict: "skpd_id,period" });
            if (workflowError) console.error("Reconciliation status update failed:", workflowError.message);
          }
          if (workflowStatusBefore && workflowStatusBefore.submitted_fingerprint &&
              ["menunggu_verifikasi", "selesai", "perlu_perbaikan"].includes(String(workflowStatusBefore.status))) {
            await createReconciliationNotifications(
              "changed-after-submit:" + activeSkpd + ":" + activePeriod + ":" + String(workflowStatusBefore.submitted_at || Date.now()),
              activeSkpd, activePeriod, "reconciliation_changed_after_submission",
              "Data berubah setelah diajukan",
              skpdName + " · " + activePeriod + " · data diubah oleh " + String(user.display_name) + "; pengajuan perlu diperiksa ulang.",
              null, user, [String(workflowStatusBefore.submitted_by || "")], false,
            );
          }
        }
      }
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
    case "operatorRegister": {
      const displayName = typeof input.displayName === "string" ? input.displayName.trim().replace(/\s+/g, " ") : "";
      const username = typeof input.username === "string" ? input.username.trim().toLowerCase() : "";
      const password = typeof input.password === "string" ? input.password : "";
      const registrationFailure = async () => {
        if (registrationIpKey) await db.rpc("erekon_operator_registration_ip_failure", { p_ip_key: registrationIpKey });
      };
      validateIdentity(displayName, username);
      validatePassword(password);
      if (registrationIpKey) {
        const { data: throttle, error: throttleError } = await db.rpc("erekon_operator_registration_ip_check", { p_ip_key: registrationIpKey });
        if (throttleError) fail("Layanan pendaftaran sementara tidak tersedia. Coba kembali.", 503);
        if (throttle?.blocked) fail("Terlalu banyak percobaan pendaftaran. Coba kembali setelah 15 menit.", 429);
      }
      const normalizedName = normalizeFullName(displayName);
      const { data: eligible, error: eligibleError } = await db.from("erekon_operator_eligible_names")
        .select("id,full_name,normalized_name,active,claimed_by")
        .eq("normalized_name", normalizedName).eq("active", true).maybeSingle();
      if (eligibleError) fail("Layanan pendaftaran sementara tidak tersedia.", 503);
      if (!eligible || eligible.claimed_by) {
        await registrationFailure();
        fail("Nama lengkap tidak terdaftar atau sudah digunakan. Hubungi Administrator.", 403);
      }
      const { data: existingUser, error: existingUserError } = await db.from("erekon_users")
        .select("id").eq("username", username).maybeSingle();
      if (existingUserError) fail("Layanan pendaftaran sementara tidak tersedia.", 503);
      if (existingUser) {
        await registrationFailure();
        fail("Username sudah digunakan. Silakan pilih username lain.", 409);
      }
      const { data: existingNameUser, error: existingNameError } = await db.from("erekon_users")
        .select("id").eq("role", "operator").ilike("display_name", eligible.full_name).maybeSingle();
      if (existingNameError) fail("Layanan pendaftaran sementara tidak tersedia.", 503);
      if (existingNameUser) {
        await registrationFailure();
        fail("Nama ini sudah memiliki akun Operator. Hubungi Administrator.", 409);
      }
      const fields = await newPasswordFields(password);
      const { error: insertError } = await db.from("erekon_operator_registration_requests").insert({
        eligible_name_id: eligible.id, full_name: eligible.full_name, username,
        ...fields, status: "pending",
      });
      if (insertError) {
        await registrationFailure();
        fail(insertError.code === "23505"
          ? "Nama atau username sudah memiliki permohonan. Hubungi Administrator."
          : "Permohonan pendaftaran gagal disimpan. Coba kembali.", insertError.code === "23505" ? 409 : 500);
      }
      await audit(null, "operator_registration_requested", "auth", "Permohonan akun Operator baru: " + username);
      await createGeneralNotification("registration-requested:" + String(eligible.id) + ":" + username, "operator_registration_requested",
        "Permohonan akun Operator baru", String(eligible.full_name) + " mengajukan pendaftaran dengan username " + username + ".",
        null, [], null, true);
      return { ok: true, message: "Permohonan berhasil dikirim dan menunggu persetujuan Administrator." };
    }
    case "getMySkpdResponsibility": {
      const { user } = await session(token);
      if (user.role !== "operator") return { skpd: null };
      const { data: eligibleRows, error: eligibleError } = await db.from("erekon_operator_eligible_names")
        .select("id").eq("claimed_by", user.id).limit(2);
      if (eligibleError) fail("Penugasan Operator gagal diperiksa.", 500);
      if (!eligibleRows || eligibleRows.length === 0) return { skpd: null };
      if (eligibleRows.length !== 1) fail("Identitas penugasan Operator tidak tunggal. Hubungi Administrator.", 409);
      const [{ data: assignments, error: assignmentError }, { data: groups, error: groupsError }] = await Promise.all([
        db.from("erekon_skpd_responsibilities")
          .select("skpd_id").eq("eligible_operator_name_id", eligibleRows[0].id).order("skpd_id"),
        db.from("erekon_reconciliation_groups")
          .select("id,name,operator_eligible_name_id").eq("operator_eligible_name_id", eligibleRows[0].id).eq("active", true),
      ]);
      if (assignmentError || groupsError) fail("Penugasan Operator gagal dimuat.", 500);
      const groupIds = (groups || []).map((group) => String(group.id));
      const { data: groupMembers, error: groupMembersError } = groupIds.length
        ? await db.from("erekon_reconciliation_group_members").select("group_id,skpd_id").in("group_id", groupIds)
        : { data: [], error: null };
      if (groupMembersError) fail("Anggota kelompok rekonsiliasi gagal dimuat.", 500);
      const { data: state, error: stateError } = await db.from("erekon_application_state")
        .select("data").eq("singleton", true).maybeSingle();
      if (stateError || !state) fail("Master SKPD gagal dimuat.", 500);
      const skpdRows = Array.isArray((state.data as Record<string, unknown>).skpd)
        ? (state.data as Record<string, unknown>).skpd as Array<Record<string, unknown>> : [];
      const skpdById = new Map(skpdRows.map((row) => [String(row.id), row]));
      const assignedIds = new Set<string>([
        ...(assignments || []).map((assignment) => String(assignment.skpd_id)),
        ...(groupMembers || []).map((member) => String(member.skpd_id)),
      ]);
      const assignedSkpds = Array.from(assignedIds).map((id) => skpdById.get(id))
        .filter((row): row is Record<string, unknown> => !!row)
        .map((row) => ({ id: String(row.id), name: String(row.nama || "") }));
      if (assignedSkpds.length !== assignedIds.size) fail("Sebagian SKPD penugasan tidak ditemukan di Master SKPD.", 404);
      const groupDetails = (groups || []).map((group) => ({
        id: String(group.id), name: String(group.name),
        memberSkpdIds: (groupMembers || []).filter((member) => String(member.group_id) === String(group.id))
          .map((member) => String(member.skpd_id)),
      }));
      return { skpd: assignedSkpds.length === 1 ? assignedSkpds[0] : null, skpds: assignedSkpds, groups: groupDetails };
    }
    case "adminListSkpdResponsibilities": {
      await requireAdmin(token);
      const { data: state, error: stateError } = await db.from("erekon_application_state")
        .select("data").eq("singleton", true).maybeSingle();
      if (stateError || !state) fail("Data Master SKPD gagal dimuat.", 500);
      const skpdRows = Array.isArray((state.data as Record<string, unknown>).skpd)
        ? (state.data as Record<string, unknown>).skpd as Array<Record<string, unknown>> : [];
      const [{ data: assignments, error: assignmentError }, { data: operators, error: operatorError }] = await Promise.all([
        db.from("erekon_skpd_responsibilities").select("skpd_id,eligible_operator_name_id"),
        db.from("erekon_operator_eligible_names").select("id,full_name,active,claimed_by").order("full_name"),
      ]);
      if (assignmentError || operatorError) fail("Daftar penanggung jawab SKPD gagal dimuat.", 500);
      const assignmentMap = new Map((assignments || []).map((row) => [String(row.skpd_id), String(row.eligible_operator_name_id)]));
      const operatorMap = new Map((operators || []).map((row) => [String(row.id), row]));
      const rows = skpdRows.filter((row) => assignmentMap.has(String(row.id))).map((row) => {
        const operator = operatorMap.get(assignmentMap.get(String(row.id)) || "");
        return { skpdId: String(row.id), skpdName: String(row.nama || row.id),
          eligibleNameId: String(operator?.id || ""), operatorName: String(operator?.full_name || "Belum ditetapkan"),
          active: operator?.active === true, accountCreated: !!operator?.claimed_by };
      }).sort((a, b) => a.skpdName.localeCompare(b.skpdName, "id"));
      const assignedIds = new Set(rows.map((row) => row.eligibleNameId));
      const operatorChoices = (operators || []).filter((row) => assignedIds.has(String(row.id)) && row.active === true)
        .map((row) => ({ id: String(row.id), name: String(row.full_name), accountCreated: !!row.claimed_by }))
        .sort((a, b) => a.name.localeCompare(b.name, "id"));
      return { assignments: rows, operators: operatorChoices };
    }
    case "adminSetSkpdResponsibility": {
      const { user: admin } = await requireAdmin(token);
      const skpdId = String(input.skpdId || "").trim();
      const eligibleId = String(input.eligibleOperatorNameId || "").trim();
      if (!skpdId || !/^[0-9a-f-]{36}$/i.test(eligibleId)) fail("SKPD atau nama Operator tidak valid.");
      const { data: state, error: stateError } = await db.from("erekon_application_state")
        .select("data").eq("singleton", true).maybeSingle();
      if (stateError || !state) fail("Data Master SKPD gagal diperiksa.", 500);
      const skpdRows = Array.isArray((state.data as Record<string, unknown>).skpd)
        ? (state.data as Record<string, unknown>).skpd as Array<Record<string, unknown>> : [];
      const skpd = skpdRows.find((row) => String(row.id) === skpdId);
      if (!skpd) fail("SKPD tidak ditemukan dalam Master SKPD.", 404);
      const { data: operator, error: operatorError } = await db.from("erekon_operator_eligible_names")
        .select("id,full_name,active,claimed_by").eq("id", eligibleId).maybeSingle();
      if (operatorError || !operator || operator.active !== true) fail("Nama Operator tidak ditemukan atau tidak aktif.", 409);
      const { data: previous, error: previousError } = await db.from("erekon_skpd_responsibilities")
        .select("eligible_operator_name_id").eq("skpd_id", skpdId).maybeSingle();
      if (previousError) fail("Penanggung jawab sebelumnya gagal diperiksa.", 500);
      if (previous?.eligible_operator_name_id === eligibleId) return { ok: true, unchanged: true };
      const { data: oldOperator } = previous
        ? await db.from("erekon_operator_eligible_names").select("id,full_name,claimed_by")
          .eq("id", previous.eligible_operator_name_id).maybeSingle()
        : { data: null };
      const { error: saveError } = await db.from("erekon_skpd_responsibilities").upsert({
        skpd_id: skpdId, eligible_operator_name_id: eligibleId, assigned_by: admin.id, updated_at: new Date().toISOString(),
      }, { onConflict: "skpd_id" });
      if (saveError) fail("Perubahan penanggung jawab gagal disimpan.", 500);
      const recipients: Array<{ userId?: string; eligibleNameId?: string }> = [];
      if (oldOperator) recipients.push(oldOperator.claimed_by
        ? { userId: String(oldOperator.claimed_by) } : { eligibleNameId: String(oldOperator.id) });
      recipients.push(operator.claimed_by
        ? { userId: String(operator.claimed_by) } : { eligibleNameId: String(operator.id) });
      const oldName = String(oldOperator?.full_name || "Belum ditetapkan");
      await createGeneralNotification(
        "responsibility-changed:" + skpdId + ":" + Date.now(), "skpd_responsibility_changed",
        "Penanggung jawab SKPD berubah",
        String(skpd.nama || skpdId) + " · penanggung jawab sebelumnya: " + oldName + " · penanggung jawab baru: " + String(operator.full_name) + " · diubah oleh Admin.",
        admin, recipients, skpdId,
      );
      await audit(admin, "skpd_responsibility_changed", "users",
        String(skpd.nama || skpdId) + ": " + oldName + " → " + String(operator.full_name));
      return { ok: true, oldOperator: oldName, newOperator: String(operator.full_name) };
    }
    case "adminClearSkpdResponsibility": {
      const { user: admin } = await requireAdmin(token);
      const skpdId = String(input.skpdId || "").trim();
      if (!skpdId) fail("SKPD tidak valid.");
      const { data: state, error: stateError } = await db.from("erekon_application_state")
        .select("data").eq("singleton", true).maybeSingle();
      if (stateError || !state) fail("Data Master SKPD gagal diperiksa.", 500);
      const skpdRows = Array.isArray((state.data as Record<string, unknown>).skpd)
        ? (state.data as Record<string, unknown>).skpd as Array<Record<string, unknown>> : [];
      const skpd = skpdRows.find((row) => String(row.id) === skpdId);
      if (!skpd) fail("SKPD tidak ditemukan dalam Master SKPD.", 404);
      const { data: previous, error: previousError } = await db.from("erekon_skpd_responsibilities")
        .select("eligible_operator_name_id").eq("skpd_id", skpdId).maybeSingle();
      if (previousError) fail("Penanggung jawab sebelumnya gagal diperiksa.", 500);
      if (!previous) return { ok: true, unchanged: true };
      const { data: oldOperator, error: oldOperatorError } = await db.from("erekon_operator_eligible_names")
        .select("id,full_name,claimed_by").eq("id", previous.eligible_operator_name_id).maybeSingle();
      if (oldOperatorError) fail("Data penanggung jawab gagal diperiksa.", 500);
      const { error: deleteError } = await db.from("erekon_skpd_responsibilities")
        .delete().eq("skpd_id", skpdId);
      if (deleteError) fail("Penugasan SKPD gagal dikosongkan.", 500);
      const recipients: Array<{ userId?: string; eligibleNameId?: string }> = [];
      if (oldOperator) recipients.push(oldOperator.claimed_by
        ? { userId: String(oldOperator.claimed_by) } : { eligibleNameId: String(oldOperator.id) });
      const oldName = String(oldOperator?.full_name || "Penanggung jawab sebelumnya");
      await createGeneralNotification(
        "responsibility-cleared:" + skpdId + ":" + Date.now(), "skpd_responsibility_cleared",
        "Penugasan SKPD dikosongkan",
        String(skpd.nama || skpdId) + " · penanggung jawab sebelumnya: " + oldName + " · penugasan dikosongkan oleh Admin.",
        admin, recipients, skpdId, true,
      );
      await audit(admin, "skpd_responsibility_cleared", "users",
        String(skpd.nama || skpdId) + ": " + oldName + " → penugasan dikosongkan");
      return { ok: true, oldOperator: oldName, cleared: true };
    }
    case "adminListEligibleOperatorNames": {
      await requireAdmin(token);
      const { data, error } = await db.from("erekon_operator_eligible_names")
        .select("id,full_name,active,claimed_by,claimed_at,created_at")
        .order("created_at", { ascending: true });
      if (error) fail("Daftar nama Operator gagal dimuat.", 500);
      return (data || []).map((row) => ({
        id: row.id, fullName: row.full_name, active: row.active,
        alreadyRegistered: !!row.claimed_by, createdAt: row.created_at,
      }));
    }
    case "adminBulkAddEligibleOperatorNames": {
      const { user: admin } = await requireAdmin(token);
      const rawNames = Array.isArray(input.names) ? input.names : [];
      if (!rawNames.length || rawNames.length > 500) fail("Impor harus berisi 1 sampai 500 nama Operator.");
      const seen = new Set<string>();
      const names: Array<{ full_name: string; normalized_name: string; created_by: string }> = [];
      for (const raw of rawNames) {
        if (typeof raw !== "string") continue;
        const fullName = raw.trim().replace(/\s+/g, " ");
        if (!fullName) continue;
        if (fullName.length > 100) fail("Ada nama yang melebihi 100 karakter: " + fullName.slice(0, 40));
        const normalizedName = normalizeFullName(fullName);
        if (seen.has(normalizedName)) continue;
        seen.add(normalizedName);
        names.push({ full_name: fullName, normalized_name: normalizedName, created_by: admin.id });
      }
      if (!names.length) fail("Tidak ditemukan nama Operator pada file Excel.");
      const { data, error } = await db.from("erekon_operator_eligible_names")
        .upsert(names, { onConflict: "normalized_name", ignoreDuplicates: true })
        .select("id");
      if (error) fail("Impor nama Operator gagal disimpan.", 500);
      const imported = data?.length || 0;
      const skipped = names.length - imported;
      await audit(admin, "operator_eligible_names_imported", "users",
        "Impor nama Operator: " + imported + " ditambahkan, " + skipped + " dilewati.");
      return { ok: true, imported, skipped, received: rawNames.length };
    }
    case "adminAddEligibleOperatorName": {
      const { user: admin } = await requireAdmin(token);
      const fullName = typeof input.fullName === "string" ? input.fullName.trim().replace(/\s+/g, " ") : "";
      if (!fullName || fullName.length > 100) fail("Nama lengkap wajib diisi (maksimal 100 karakter).");
      const normalizedName = normalizeFullName(fullName);
      const { data, error } = await db.from("erekon_operator_eligible_names").insert({
        full_name: fullName, normalized_name: normalizedName, created_by: admin.id,
      }).select("id,full_name,active,created_at").single();
      if (error) fail(error.code === "23505" ? "Nama tersebut sudah ada dalam daftar." : "Nama Operator gagal ditambahkan.", error.code === "23505" ? 409 : 500);
      await audit(admin, "operator_eligible_name_added", "users", "Menambahkan nama yang diizinkan: " + fullName);
      return { ok: true, item: { id: data.id, fullName: data.full_name, active: data.active, alreadyRegistered: false, createdAt: data.created_at } };
    }
    case "adminSetEligibleOperatorNameActive": {
      const { user: admin } = await requireAdmin(token);
      const id = String(input.id || "");
      const active = input.active === true;
      const { data, error } = await db.from("erekon_operator_eligible_names").update({ active })
        .eq("id", id).is("claimed_by", null)
        .select("id,full_name,active").maybeSingle();
      if (error || !data) fail("Nama tidak ditemukan atau sudah digunakan oleh akun Operator.", 409);
      await audit(admin, active ? "operator_eligible_name_activated" : "operator_eligible_name_deactivated", "users", data.full_name);
      return { ok: true };
    }
    case "adminDeleteEligibleOperatorName": {
      const { user: admin } = await requireAdmin(token);
      const id = String(input.id || "");
      if (!/^[0-9a-f-]{36}$/i.test(id)) fail("ID nama Operator tidak valid.");
      const { data, error } = await db.from("erekon_operator_eligible_names").delete()
        .eq("id", id).is("claimed_by", null)
        .select("id,full_name").maybeSingle();
      if (error?.code === "23503") fail("Nama masih terkait dengan permohonan pendaftaran. Selesaikan atau tolak permohonan tersebut terlebih dahulu.", 409);
      if (error) fail("Nama Operator gagal dihapus.", 500);
      if (!data) fail("Nama tidak ditemukan atau sudah digunakan oleh akun Operator.", 409);
      await audit(admin, "operator_eligible_name_deleted", "users", "Menghapus nama yang diizinkan: " + data.full_name);
      return { ok: true };
    }
    case "adminListOperatorRegistrationRequests": {
      await requireAdmin(token);
      const status = String(input.status || "pending");
      if (!["pending", "approved", "rejected", "all"].includes(status)) fail("Filter status tidak valid.");
      let query = db.from("erekon_operator_registration_requests")
        .select("id,full_name,username,status,created_at,reviewed_at,rejection_reason")
        .order("created_at", { ascending: false }).limit(100);
      if (status !== "all") query = query.eq("status", status);
      const { data, error } = await query;
      if (error) fail("Daftar permohonan Operator gagal dimuat.", 500);
      return (data || []).map((row) => ({
        id: row.id, fullName: row.full_name, username: row.username,
        status: row.status, createdAt: row.created_at,
        reviewedAt: row.reviewed_at, rejectionReason: row.rejection_reason,
      }));
    }
    case "adminReviewOperatorRegistration": {
      const { user: admin } = await requireAdmin(token);
      const requestId = String(input.requestId || "");
      const decision = String(input.decision || "");
      if (!requestId || !["approve", "reject"].includes(decision)) fail("Keputusan permohonan tidak valid.");
      if (decision === "approve") {
        const { data, error } = await db.rpc("erekon_approve_operator_registration", {
          p_request_id: requestId, p_admin_id: admin.id,
        });
        if (error) fail(error.message || "Persetujuan akun gagal diproses.", 409);
        await audit(admin, "operator_registration_approved", "users", "Menyetujui akun Operator: " + String(data?.username || ""));
        const approvedUsername = String(data?.username || "");
        const { data: approvedUser } = await db.from("erekon_users").select("id").eq("username", approvedUsername).maybeSingle();
        await createGeneralNotification("registration-approved:" + requestId, "operator_registration_approved",
          "Akun Operator disetujui", "Akun " + approvedUsername + " telah disetujui dan dapat digunakan.", admin,
          approvedUser?.id ? [{ userId: String(approvedUser.id) }] : []);
        return { ok: true, user: { username: data.username, displayName: data.displayName } };
      }
      const { data: rejectedRequest } = await db.from("erekon_operator_registration_requests")
        .select("full_name,username").eq("id", requestId).maybeSingle();
      const reason = typeof input.reason === "string" ? input.reason.trim().slice(0, 250) : "";
      const { error } = await db.rpc("erekon_reject_operator_registration", {
        p_request_id: requestId, p_admin_id: admin.id, p_reason: reason || null,
      });
      if (error) fail(error.message || "Penolakan permohonan gagal diproses.", 409);
      await audit(admin, "operator_registration_rejected", "users", "Menolak permohonan akun Operator: " + requestId);
      await createGeneralNotification("registration-rejected:" + requestId, "operator_registration_rejected",
        "Permohonan akun Operator ditolak",
        String(rejectedRequest?.full_name || rejectedRequest?.username || "Permohonan Operator") +
          (reason ? " · alasan: " + reason : " · tanpa alasan tambahan."), admin);
      return { ok: true };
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
      const normalizedDisplayName = normalizeFullName(String(input.displayName).trim());
      const { data: eligibleName, error: eligibleLookupError } = await db.from("erekon_operator_eligible_names")
        .select("id,claimed_by,active").eq("normalized_name", normalizedDisplayName).maybeSingle();
      if (eligibleLookupError) fail("Kecocokan nama Operator gagal diperiksa.", 500);
      if (eligibleName && (eligibleName.active !== true || eligibleName.claimed_by)) {
        fail("Nama ini sudah terhubung atau tidak aktif pada daftar Operator yang diizinkan.", 409);
      }
      const fields = await newPasswordFields(input.temporaryPassword);
      const { data: user, error } = await db.from("erekon_users").insert({
        display_name: String(input.displayName).trim(), username, role: "operator", active: true,
        ...fields, must_change_password: true,
      }).select("*").single();
      if (error) fail(error.code === "23505" ? "Username sudah digunakan." : "Akun operator gagal dibuat.", 409);
      if (eligibleName) {
        const { error: claimError } = await db.from("erekon_operator_eligible_names")
          .update({ claimed_by: user.id, claimed_at: new Date().toISOString() })
          .eq("id", eligibleName.id).is("claimed_by", null);
        if (claimError) {
          await db.from("erekon_users").delete().eq("id", user.id);
          fail("Akun gagal dihubungkan ke nama Operator. Tidak ada akun baru yang disimpan.", 409);
        }
      }
      await audit(admin, "user_created", "users", "Membuat akun operator: " + username);
      await createGeneralNotification("operator-created:" + String(user.id), "operator_account_created",
        "Akun Operator dibuat", "Akun " + String(user.display_name) + " (" + username + ") telah dibuat oleh Admin.",
        admin, [{ userId: String(user.id) }]);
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
      await createGeneralNotification("operator-password-reset:" + userId + ":" + Date.now(), "operator_password_reset",
        "Password akun direset", "Password akun Operator " + user.username + " telah direset oleh Admin. Gunakan password sementara yang diberikan Admin.",
        admin, [{ userId }]);
      return { ok: true };
    }
    case "adminSetOperatorActive": {
      const { user: admin } = await requireAdmin(token);
      const userId = String(input.userId || "");
      const active = input.active === true;
      let user: Record<string, unknown> | null = null;
      if (!active) {
        const { data, error } = await db.rpc("erekon_deactivate_operator", { p_user_id: userId });
        if (error || !data) fail("Akun Operator gagal dinonaktifkan. Tidak ada perubahan yang diterapkan.", 409);
        user = data as Record<string, unknown>;
      } else {
        const { data, error } = await db.from("erekon_users").update({ active: true })
          .eq("id", userId).eq("role", "operator")
          .select("id,display_name,username,role,active,must_change_password,created_at,last_login_at").maybeSingle();
        if (error || !data) fail("Akun operator tidak ditemukan.", 404);
        user = data as Record<string, unknown>;
      }
      await audit(admin, active ? "user_activated" : "user_deactivated_departed", "users",
        String(user.username || "") + (active ? "" : " — akun dinonaktifkan, sesi dicabut, dan nama pendaftaran ditutup"));
      await createGeneralNotification("operator-status:" + userId + ":" + (active ? "active:" : "inactive:") + Date.now(),
        active ? "operator_account_activated" : "operator_account_deactivated",
        active ? "Akun Operator diaktifkan" : "Akun Operator dinonaktifkan",
        "Akun Operator " + String(user.display_name || user.username || "") +
          (active ? " telah diaktifkan kembali." : " dinonaktifkan oleh Admin; akses login telah dicabut."),
        admin, [{ userId }]);
      return { ok: true, user: publicUser(user) };
    }
    case "adminDeleteOperator": {
      const { user: admin } = await requireAdmin(token);
      const userId = String(input.userId || "");
      const { data: user, error: lookupError } = await db.from("erekon_users")
        .select("id,username").eq("id", userId).eq("role", "operator").maybeSingle();
      if (lookupError || !user) fail("Akun operator tidak ditemukan.", 404);
      const { data: deleted, error: deleteError } = await db.rpc("erekon_delete_operator", { p_user_id: userId });
      if (deleteError || !deleted) fail(deleteError?.message || "Akun Operator gagal dihapus. Tidak ada perubahan yang diterapkan.", 409);
      await audit(admin, "user_deleted", "users", "Menghapus akun operator: " + user.username);
      await createGeneralNotification("operator-deleted:" + userId + ":" + Date.now(), "operator_account_deleted",
        "Akun Operator dihapus", "Akun Operator " + user.username + " telah dihapus oleh Admin.", admin);
      return { ok: true };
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
  if (!isAllowedRequestOriginForApp(origin, req.headers.get("referer"))) return response({ ok: false, message: "Asal permintaan tidak diizinkan." }, 403, origin);
  try {
    if (!SUPABASE_URL || !SERVICE_KEY) fail("Konfigurasi backend belum lengkap.", 500);
    const declaredLength = Number(req.headers.get("content-length") || 0);
    if (declaredLength > MAX_REQUEST_BYTES) fail("Ukuran permintaan melebihi batas 9 MB.", 413);
    const reader = req.body?.getReader();
    if (!reader) fail("Isi permintaan tidak tersedia.");
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_REQUEST_BYTES) {
        await reader.cancel();
        fail("Ukuran permintaan melebihi batas 9 MB.", 413);
      }
      chunks.push(value);
    }
    const bytes = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
    let body: Record<string, unknown>;
    try { body = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes)); }
    catch (_) { fail("Format JSON permintaan tidak valid.", 400); }
    if (!body || typeof body !== "object" || typeof body.action !== "string") fail("Permintaan tidak valid.");
    // Hash only the trusted client-IP key needed by this action.
    // Avoid doing both HMAC operations for every API request.
    const needsLoginIp = body.action === "login";
    const needsRegistrationIp = body.action === "operatorRegister";
    const ipAddress = (needsLoginIp || needsRegistrationIp) ? trustedClientIp(req.headers) : "";
    const clientIpKey = needsLoginIp && ipAddress
      ? await keyedIpHash("erekon-login-ip:" + ipAddress) : "";
    const registrationIpKey = needsRegistrationIp && ipAddress
      ? await keyedIpHash("erekon-registration-ip:" + ipAddress) : "";
    const result = await handle(body.action, body, clientIpKey, registrationIpKey);
    return response(result, 200, origin);
  } catch (error) {
    const status = Number((error as { status?: number }).status) || 500;
    const message = error instanceof Error ? error.message : "Terjadi kesalahan server.";
    return response({ ok: false, message }, status, origin);
  }
});
