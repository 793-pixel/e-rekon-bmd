// Same-origin preview gateway for the E-REKON frontend and authenticated API.
// The static frontend is pinned to an audited commit; the browser never runs on
// the shared raw.githack.com origin.
const FRONTEND_BASE = "https://raw.githack.com/793-pixel/e-rekon-bmd/9c4c2edc213dad4c3f90be6ff893cf495d9b3926/";
const API_URL = Deno.env.get("SUPABASE_URL") + "/functions/v1/erekon-api";
const ROUTE_PREFIX = "/functions/v1/erekon-preview";

function errorResponse(message: string, status: number) {
  return new Response(message, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
}

async function proxyApi(req: Request, origin: string) {
  const headers = new Headers();
  const contentType = req.headers.get("content-type");
  if (contentType) headers.set("content-type", contentType);
  headers.set("origin", origin);
  headers.set("referer", origin + ROUTE_PREFIX + "/");
  const init: RequestInit = { method: req.method, headers };
  if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") init.body = await req.arrayBuffer();
  const upstream = await fetch(API_URL, init);
  const responseHeaders = new Headers(upstream.headers);
  responseHeaders.set("Cache-Control", "no-store");
  return new Response(upstream.body, { status: upstream.status, headers: responseHeaders });
}

Deno.serve(async (req: Request) => {
  const requestUrl = new URL(req.url);
  const origin = requestUrl.origin;
  const suffix = requestUrl.pathname.startsWith(ROUTE_PREFIX)
    ? requestUrl.pathname.slice(ROUTE_PREFIX.length).replace(/^\/+/, "")
    : "";

  if (suffix === "__api") {
    if (req.method !== "POST" && req.method !== "OPTIONS") return errorResponse("Method Not Allowed", 405);
    try { return await proxyApi(req, origin); }
    catch { return errorResponse("Layanan API sementara tidak tersedia.", 502); }
  }

  if (req.method !== "GET" && req.method !== "HEAD") return errorResponse("Method Not Allowed", 405);

  const path = suffix || "index.html";
  let segments: string[];
  try { segments = path.split("/").map((part) => decodeURIComponent(part)); }
  catch { return errorResponse("Invalid asset path", 400); }
  if (segments.some((part) => !part || part === "." || part === ".." || part.includes("\\") || part.includes("/"))) {
    return errorResponse("Invalid asset path", 400);
  }

  const target = new URL(segments.map(encodeURIComponent).join("/"), FRONTEND_BASE);
  target.search = requestUrl.search;
  try {
    const upstream = await fetch(target, { method: req.method, headers: { "Accept": req.headers.get("accept") || "*/*" } });
    const headers = new Headers(upstream.headers);
    headers.delete("content-security-policy");
    const extension = path.split(".").pop()?.toLowerCase() || "";
    const contentTypes: Record<string, string> = {
      html: "text/html; charset=utf-8",
      js: "application/javascript; charset=utf-8",
      css: "text/css; charset=utf-8",
      json: "application/json; charset=utf-8",
      png: "image/png",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      svg: "image/svg+xml",
      ico: "image/x-icon",
    };
    headers.set("Content-Type", contentTypes[extension] || "application/octet-stream");
    headers.set("X-Content-Type-Options", "nosniff");
    headers.set("Cache-Control", path === "index.html" ? "no-store" : "public, max-age=300");
    return new Response(req.method === "HEAD" ? null : upstream.body, { status: upstream.status, headers });
  } catch {
    return errorResponse("Aset aplikasi gagal dimuat. Silakan muat ulang halaman.", 502);
  }
});
