// Serve the audited operator-interface update from its immutable Git commit.
const FRONTEND_URL = "https://raw.githack.com/793-pixel/e-rekon-bmd/738923f0171dc89e09416e6273949b3138107481/";
Deno.serve((req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405 });
  }
  return Response.redirect(FRONTEND_URL, 302);
});
