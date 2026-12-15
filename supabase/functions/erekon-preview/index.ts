// Serve the application from its project-specific public Storage origin.
// The Storage endpoint serves HTML with the correct MIME type; Edge Functions do not.
const FRONTEND_URL = "https://cdctygruztogbklmjtne.supabase.co/storage/v1/object/public/erekon-preview-static/index.html";

Deno.serve((req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405 });
  }
  return Response.redirect(FRONTEND_URL, 302);
});
