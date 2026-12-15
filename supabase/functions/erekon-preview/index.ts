// Redirects the preview URL to the pinned static frontend on the CDN.
// HTML must not be served directly by Supabase Edge Functions on the default
// supabase.co domain; the platform rewrites it to text/plain.
const FRONTEND_URL = "https://raw.githack.com/793-pixel/e-rekon-bmd/1b79f7a08d596a9d68897510af52cf5fd9e03be3/";

Deno.serve((req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405 });
  }
  return Response.redirect(FRONTEND_URL, 302);
});
