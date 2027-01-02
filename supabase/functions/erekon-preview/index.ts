const FRONTEND_URL = "https://sikayangan-preview.pages.dev/";

Deno.serve((_req: Request) => {
  return Response.redirect(FRONTEND_URL, 302);
});
