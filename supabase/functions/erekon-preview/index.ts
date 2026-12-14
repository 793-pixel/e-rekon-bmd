// E-REKON BMD preview redirector.
// Serve the actual HTML document from GitHub's raw preview host, which renders
// HTML as a document; Supabase remains the API and database host.
const PREVIEW_BASE = "https://raw.githack.com/793-pixel/e-rekon-bmd/15c60ec51bdecb6ae38015970e6a0ffa5f7e584f/";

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
  const assetPath = !path || path === "/" ? "index.html" : path.replace(/^\/+/, "");
  return Response.redirect(PREVIEW_BASE + assetPath, 302);
});
