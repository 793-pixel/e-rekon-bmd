// Preview entry point. Keep the frontend pinned to the audited commit.
const PREVIEW_URL = "https://raw.githack.com/793-pixel/e-rekon-bmd/44234823d1fa1ccf2b2f17707682f48f6f2ce474/";

Deno.serve((req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { "Allow": "GET, HEAD", "Cache-Control": "no-store" },
    });
  }
  return new Response(null, { status: 302, headers: { "Location": PREVIEW_URL, "Cache-Control": "no-store" } });
});
