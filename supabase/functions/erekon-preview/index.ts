const FRONTEND_URL = "https://raw.githack.com/793-pixel/e-rekon-bmd/preview/";

Deno.serve((_req: Request) => {
  return Response.redirect(FRONTEND_URL, 302);
});
