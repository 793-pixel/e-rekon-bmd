const FRONTEND_URL = "https://cdctygruztogbklmjtne.supabase.co/storage/v1/object/public/erekon-preview/releases/b19fd7a0c4e5e9d2332380d52d3e4e196d06d4dc/index.html";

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
