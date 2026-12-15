// Serve the audited operator-interface update from its immutable Git commit.
const FRONTEND_URL = "https://raw.githack.com/793-pixel/e-rekon-bmd/86885ac7de891ecb3a68b837ad2a9a19e837c2cf/";
Deno.serve((req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405 });
  }
  return Response.redirect(FRONTEND_URL, 302);
});
