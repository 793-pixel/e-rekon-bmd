// E-REKON BMD preview redirector.
// Static assets are served from a pinned GitHub commit via jsDelivr so HTML/CSS/JS
// receive their correct MIME types. API/database remain on Supabase.
const CDN_BASE = "https://cdn.jsdelivr.net/gh/793-pixel/e-rekon-bmd@d11ae26563ff7dabe25065b02d36f2f98bef0956/";

Deno.serve((req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { "Allow": "GET, HEAD", "Cache-Control": "no-store" }
    });
  }

  const url = new URL(req.url);
  const prefix = "/functions/v1/erekon-preview";
  const path = url.pathname.startsWith(prefix)
    ? url.pathname.slice(prefix.length)
    : "/";
  const assetPath = !path || path === "/" ? "index.html" : path.replace(/^\\/+/, "");
  const target = CDN_BASE + assetPath;

  return new Response(null, {
    status: 302,
    headers: {
      "Location": target,
      "Cache-Control": "no-store"
    }
  });
});
