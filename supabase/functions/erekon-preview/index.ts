// Serve the audited operator-interface update from its immutable Git commit.
const FRONTEND_URL = "https://raw.githack.com/793-pixel/e-rekon-bmd/e489d8be89cfb8f9101895cd8080fa885590081e/";
Deno.serve((req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405 });
  }
  return Response.redirect(FRONTEND_URL, 302);
});
