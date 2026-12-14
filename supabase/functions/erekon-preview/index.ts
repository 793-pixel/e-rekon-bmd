// Preview entry point. The application source is pinned to the audited commit.
const PREVIEW_URL = "https://raw.githack.com/793-pixel/e-rekon-bmd/96ba4f6787451d3611800fd18f7edb8e62301814/";

Deno.serve((req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { "Allow": "GET, HEAD", "Cache-Control": "no-store" },
    });
  }
  return new Response(null, { status: 302, headers: { "Location": PREVIEW_URL, "Cache-Control": "no-store" } });
});
