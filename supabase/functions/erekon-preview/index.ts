// E-REKON BMD preview host.
// Serve the audited static app from the Supabase project origin instead of
// redirecting to a shared CDN origin. This keeps sessionStorage and API CORS
// scoped to this project origin.
const SOURCE_BASE = "https://raw.githubusercontent.com/793-pixel/e-rekon-bmd/8880f5e434b9434ea28b817e8dc5599575cf39c4/";
const PREFIX = "/functions/v1/erekon-preview";
const CONTENT_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".png": "image/png",
};

function assetPath(pathname: string): string | null {
  const suffix = pathname.startsWith(PREFIX) ? pathname.slice(PREFIX.length) : "/";
  let decoded: string;
  try {
    decoded = decodeURIComponent(suffix || "/");
  } catch {
    return null;
  }
  const path = decoded.replace(/^\/+/, "") || "index.html";
  if (path.includes("\\") || path.split("/").some((part) => !part || part === "." || part === "..")) return null;
  const allowed = new Set([
    "index.html",
    "script.js",
    "style.css",
    "supabase-api.js",
    "supabase-config.js",
    "assets/logo-spn.png",
  ]);
  return allowed.has(path) ? path : null;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { "Allow": "GET, HEAD", "Cache-Control": "no-store" },
    });
  }

  const requestUrl = new URL(req.url);
  if (requestUrl.pathname === PREFIX) {
    return Response.redirect(requestUrl.origin + PREFIX + "/" + requestUrl.search, 308);
  }
  const path = assetPath(requestUrl.pathname);
  if (!path) return new Response("Not Found", { status: 404, headers: { "Cache-Control": "no-store" } });

  try {
    const upstream = await fetch(SOURCE_BASE + path, { method: req.method });
    const contentType = CONTENT_TYPES[path.slice(path.lastIndexOf("."))] || "application/octet-stream";
    const isTextAsset = path.endsWith(".html") || path.endsWith(".js") || path.endsWith(".css");
    const body = req.method === "HEAD"
      ? null
      : isTextAsset ? await upstream.text() : await upstream.arrayBuffer();
    const typedBody = body === null ? null : new Blob([body], { type: contentType });
    const response = new Response(typedBody, { status: upstream.status });
    response.headers.set("Cache-Control", path === "index.html" ? "no-store" : "public, max-age=300");
    response.headers.set("X-Content-Type-Options", "nosniff");
    response.headers.set("X-Frame-Options", "DENY");
    response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
    response.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    response.headers.set("Content-Security-Policy", "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
    response.headers.set("X-Preview-Mime", contentType);
    const etag = upstream.headers.get("etag");
    if (etag) response.headers.set("ETag", etag);
    return response;
  } catch {
    return new Response("Preview source temporarily unavailable.", {
      status: 502,
      headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
    });
  }
});
