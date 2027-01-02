const FRONTEND_URL = "https://e-rekon-bmd-preview.onrender.com/";

Deno.serve((_req: Request) => {
  return Response.redirect(FRONTEND_URL, 302);
});
