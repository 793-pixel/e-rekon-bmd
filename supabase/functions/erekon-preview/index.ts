// Preview entry point. Keep the frontend pinned to the audited commit.
const PREVIEW_URL = "https://raw.githack.com/793-pixel/e-rekon-bmd/857cd5c121bd58f6588b746606fd77adbf2d022e/";

Deno.serve((req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { "Allow": "GET, HEAD", "Cache-Control": "no-store" },
    });
  }
  return new Response(null, { status: 302, headers: { "Location": PREVIEW_URL, "Cache-Control": "no-store" } });
});
