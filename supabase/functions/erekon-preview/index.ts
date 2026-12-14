// Preview entry point. The application source is pinned to the audited commit.
const PREVIEW_URL = "https://raw.githack.com/793-pixel/e-rekon-bmd/195a8b8eceee63416c6e8603ba12aa46440f7122/";

Deno.serve((req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { "Allow": "GET, HEAD", "Cache-Control": "no-store" },
    });
  }
  return Response.redirect(PREVIEW_URL, 302);
});
