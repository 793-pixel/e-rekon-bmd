// Preview entry point. The application source is pinned to the audited commit.
const PREVIEW_URL = "https://raw.githack.com/793-pixel/e-rekon-bmd/249709551e74f9929ccabca546d6dd8c93ca0aec/";

Deno.serve((req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { "Allow": "GET, HEAD", "Cache-Control": "no-store" },
    });
  }
  return Response.redirect(PREVIEW_URL, 302);
});
