import { createClient } from "https://esm.sh/@supabase/supabase-js@2.120.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const APP_ORIGIN = "https://raw.githack.com";
const APP_REFERER_PREFIX = "https://raw.githack.com/793-pixel/e-rekon-bmd/preview/";
const MAX_BAR_BYTES = 50 * 1024 * 1024;
const db = createClient(SUPABASE_URL, SERVICE_KEY, { auth: { persistSession: false, autoRefreshToken: false } });

function jsonError(message: string, status: number, origin: string | null) {
  return new Response(JSON.stringify({ ok: false, message }), { status, headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": origin === APP_ORIGIN ? APP_ORIGIN : "null",
    "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin", "Cache-Control": "no-store",
  }});
}
function fail(message: string, status = 400): never { throw Object.assign(new Error(message), { status }); }
function isAllowedAppRequest(origin: string | null, referer: string | null): boolean {
  return origin === APP_ORIGIN && !!referer && referer.startsWith(APP_REFERER_PREFIX);
}
async function sha256(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function getSession(token: string) {
  if (typeof token !== "string" || token.length < 40 || token.length > 200) fail("Sesi tidak berlaku. Silakan login kembali.", 401);
  const tokenHash = await sha256(token);
  const { data: record, error } = await db.from("erekon_sessions").select("token_hash,user_id,created_at,expires_at").eq("token_hash", tokenHash).maybeSingle();
  if (error || !record || new Date(record.expires_at).getTime() <= Date.now() || Date.now() - new Date(record.created_at).getTime() > 12 * 60 * 60 * 1000) fail("Sesi berakhir. Silakan login kembali.", 401);
  const { data: user, error: userError } = await db.from("erekon_users").select("id,display_name,username,role,active,must_change_password").eq("id", record.user_id).eq("active", true).maybeSingle();
  if (userError || !user) fail("Akun tidak aktif. Silakan login kembali.", 401);
  if (user.must_change_password) fail("Password sementara wajib diganti sebelum menggunakan aplikasi.", 403);
  const { error: sessionUpdateError } = await db.from("erekon_sessions").update({ expires_at: new Date(Date.now() + 30 * 60 * 1000).toISOString(), last_seen_at: new Date().toISOString() }).eq("token_hash", tokenHash);
  if (sessionUpdateError) fail("Sesi gagal diperiksa. Silakan coba kembali.", 500);
  return user as Record<string, unknown>;
}
async function operatorMayViewBar(userId: string, skpdId: string) {
  const { data, error } = await db.from("erekon_skpd_responsibilities").select("eligible:erekon_operator_eligible_names(claimed_by)").eq("skpd_id", skpdId).maybeSingle();
  if (error) fail("Penanggung jawab SKPD gagal diperiksa.", 500);
  const value = data?.eligible as unknown;
  const eligible = (Array.isArray(value) ? value[0] : value) as Record<string, unknown> | null;
  return !!eligible && String(eligible.claimed_by || "") === userId;
}
Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") {
    if (!isAllowedAppRequest(origin, req.headers.get("referer"))) return jsonError("Asal permintaan tidak diizinkan.", 403, origin);
    return new Response(null, { status: 204, headers: { "Access-Control-Allow-Origin": APP_ORIGIN, "Access-Control-Allow-Headers": "content-type", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Max-Age": "600", "Vary": "Origin" } });
  }
  if (req.method !== "POST") return jsonError("Metode tidak diizinkan.", 405, origin);
  if (!isAllowedAppRequest(origin, req.headers.get("referer"))) return jsonError("Asal permintaan tidak diizinkan.", 403, origin);
  try {
    const input = await req.json(), skpdId = String(input?.skpdId || "").trim(), period = String(input?.period || "").trim();
    const groupId=String(input?.groupId||"").trim();
    if(groupId){
      if(groupId.length>120||!period||period.length>80)fail("Identitas kelompok dan periode tidak valid.");
      const user=await getSession(input?.token);
      if(user.role!=="admin"&&user.role!=="operator")fail("Akses tidak diizinkan.",403);
      const {data:group,error:groupError}=await db.from("erekon_reconciliation_groups")
        .select("id,name,operator_eligible_name_id").eq("id",groupId).eq("active",true).maybeSingle();
      if(groupError||!group)fail("Kelompok rekonsiliasi tidak ditemukan.",404);
      const {data:row,error}=await db.from("erekon_group_reconciliation_status")
        .select("group_id,period,status,bar_object_path,bar_file_name,bar_file_size,bar_status")
        .eq("group_id",groupId).eq("period",period).maybeSingle();
      if(error||!row||!row.bar_object_path||!["menunggu_verifikasi","perlu_perbaikan","disetujui"].includes(String(row.bar_status)))fail("Dokumen BAR gabungan belum tersedia.",404);
      if(user.role==="operator"){
        const [{data:owner,error:ownerError},{data:members,error:membersError},{data:assignments,error:assignmentError}]=await Promise.all([
          db.from("erekon_operator_eligible_names").select("claimed_by").eq("id",String(group.operator_eligible_name_id||"")).maybeSingle(),
          db.from("erekon_reconciliation_group_members").select("skpd_id").eq("group_id",groupId),
          db.from("erekon_skpd_responsibilities").select("skpd_id,eligible:erekon_operator_eligible_names(claimed_by)"),
        ]);
        if(ownerError||membersError||assignmentError)fail("Hak akses BAR gabungan gagal diperiksa.",500);
        const isOwner=String(owner?.claimed_by||"")===String(user.id);
        const memberIds=new Set((members||[]).map(x=>String(x.skpd_id)));
        const canAssist=(assignments||[]).some(x=>{
          const rel=x.eligible as unknown,eligible=(Array.isArray(rel)?rel[0]:rel) as Record<string,unknown>|null;
          return memberIds.has(String(x.skpd_id))&&String(eligible?.claimed_by||"")===String(user.id);
        });
        if(!isOwner&&!canAssist)fail("Akun Operator ini tidak memiliki penugasan pada anggota kelompok tersebut.",403);
      }
      const expectedSize=Number(row.bar_file_size||0);
      if(expectedSize<1||expectedSize>=50000000)fail("Ukuran dokumen BAR gabungan tidak valid.",409);
      const {data:file,error:downloadError}=await db.storage.from("erekon-pdf").download(String(row.bar_object_path));
      if(downloadError||!file)fail("Dokumen BAR gabungan gagal diambil dari penyimpanan.",404);
      if(file.size!==expectedSize||file.size>=50000000)fail("Ukuran dokumen BAR gabungan tidak sesuai dengan catatan unggahan.",409);
      const header=new Uint8Array(await file.slice(0,5).arrayBuffer());
      if(new TextDecoder().decode(header)!=="%PDF-")fail("File yang tersimpan bukan dokumen PDF yang valid.",415);
      const actorName=String(user.display_name||user.username||"Pengguna").slice(0,100);
      const {error:auditError}=await db.from("erekon_audit_logs").insert({
        user_id:user.id,display_name:actorName,username:user.username,action:"group_reconciliation_bar_previewed",
        module:"group_reconciliation",detail:"Melihat preview BAR gabungan "+String(group.name)+" · "+period+" · "+String(row.bar_file_name||"BAR.pdf").slice(0,160)
      });
      if(auditError)fail("Aktivitas preview BAR gabungan gagal dicatat. Dokumen tidak ditampilkan.",500);
      const safeName=String(row.bar_file_name||"BAR_Gabungan.pdf").replace(/[\r\n"]/g,"_").slice(0,160);
      return new Response(file.stream(),{status:200,headers:{
        "Content-Type":"application/pdf","Content-Disposition":"inline; filename=\"BAR-Gabungan.pdf\"; filename*=UTF-8''"+encodeURIComponent(safeName),
        "Content-Length":String(file.size),"Cache-Control":"private, no-store, max-age=0","Pragma":"no-cache",
        "X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer","Access-Control-Allow-Origin":APP_ORIGIN,
        "Access-Control-Expose-Headers":"Content-Disposition","Vary":"Origin",
      }});
    }
    if (!skpdId || skpdId.length > 120 || !period || period.length > 80) fail("Identitas SKPD dan periode wajib diisi.");
    const user = await getSession(input?.token);
    if (user.role !== "admin" && user.role !== "operator") fail("Akses tidak diizinkan.", 403);
    const { data: row, error } = await db.from("erekon_reconciliation_status").select("skpd_id,period,bar_object_path,bar_file_name,bar_file_size,bar_status").eq("skpd_id", skpdId).eq("period", period).maybeSingle();
    if (error || !row || !row.bar_object_path || !["menunggu_verifikasi", "perlu_perbaikan", "disetujui"].includes(String(row.bar_status))) fail("Dokumen BAR belum tersedia.", 404);
    if (user.role === "operator" && !await operatorMayViewBar(String(user.id), skpdId)) fail("Akun Operator ini tidak berwenang melihat BAR untuk SKPD tersebut.", 403);
    const expectedSize = Number(row.bar_file_size || 0);
    if (expectedSize < 1 || expectedSize > MAX_BAR_BYTES) fail("Ukuran dokumen BAR tidak valid.", 409);
    const { data: file, error: downloadError } = await db.storage.from("erekon-pdf").download(String(row.bar_object_path));
    if (downloadError || !file) fail("Dokumen BAR gagal diambil dari penyimpanan.", 404);
    if (file.size < 1 || file.size > MAX_BAR_BYTES || file.size !== expectedSize) fail("Ukuran dokumen BAR tidak sesuai dengan catatan unggahan.", 409);
    const header = new Uint8Array(await file.slice(0, 5).arrayBuffer());
    if (new TextDecoder().decode(header) !== "%PDF-") fail("File yang tersimpan bukan dokumen PDF yang valid.", 415);
    const actorName = String(user.display_name || user.username || "Pengguna").slice(0, 100);
    const { error: auditError } = await db.from("erekon_audit_logs").insert({ user_id: user.id, display_name: actorName, username: user.username, action: "reconciliation_bar_previewed", module: "reconciliation", detail: "Melihat preview BAR " + skpdId + " · " + period + " · " + String(row.bar_file_name || "BAR.pdf").slice(0, 160) });
    if (auditError) fail("Aktivitas preview BAR gagal dicatat. Dokumen tidak ditampilkan.", 500);
    const safeName = String(row.bar_file_name || "BAR.pdf").replace(/[\r\n"]/g, "_").slice(0, 160);
    return new Response(file.stream(), { status: 200, headers: {
      "Content-Type": "application/pdf", "Content-Disposition": "inline; filename=\"BAR.pdf\"; filename*=UTF-8''" + encodeURIComponent(safeName),
      "Content-Length": String(file.size), "Cache-Control": "private, no-store, max-age=0", "Pragma": "no-cache",
      "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "Access-Control-Allow-Origin": APP_ORIGIN,
      "Access-Control-Expose-Headers": "Content-Disposition", "Vary": "Origin",
    }});
  } catch (error) {
    const status = Number((error as { status?: number })?.status || 500);
    const message = status >= 500 ? "Preview BAR gagal diproses. Silakan coba kembali." : String((error as Error).message || "Permintaan tidak valid.");
    return jsonError(message, status, origin);
  }
});
