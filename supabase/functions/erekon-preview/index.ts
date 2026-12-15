const FRONTEND_URL = "https://793-pixel.github.io/e-rekon-bmd/";

Deno.serve((_req: Request) => {
  return Response.redirect(FRONTEND_URL, 302);
});
