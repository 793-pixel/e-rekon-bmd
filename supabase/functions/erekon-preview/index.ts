const FRONTEND_URL = "https://raw.githack.com/793-pixel/e-rekon-bmd/b19fd7a0c4e5e9d2332380d52d3e4e196d06d4dc/";

Deno.serve((_req: Request) => {
  return new Response(null, {
    status: 302,
    headers: {
      "Location": FRONTEND_URL,
      "Cache-Control": "no-store, max-age=0",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    },
  });
});
