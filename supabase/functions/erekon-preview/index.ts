// Redirects the preview URL to the pinned static frontend on the CDN.
// HTML must not be served directly by Supabase Edge Functions on the default
// supabase.co domain; the platform rewrites it to text/plain.
const FRONTEND_URL = "https://raw.githack.com/793-pixel/e-rekon-bmd/8185cfb21961eb5afe4de0db029823d4c3a1fe0d/";

Deno.serve((req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405 });
  }
  return Response.redirect(FRONTEND_URL, 302);
});
