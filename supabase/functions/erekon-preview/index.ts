// Serve the audited frontend from the Supabase preview origin.
// This keeps browser storage scoped to the Supabase project rather than the
// shared raw.githack origin, while static assets remain pinned to one commit.
const FRONTEND_COMMIT = "d3313570f95e9186ef14d51bd5006f4546e14626";
const FRONTEND_RAW = `https://raw.githubusercontent.com/793-pixel/e-rekon-bmd/${FRONTEND_COMMIT}/index.html`;
const FRONTEND_BASE = `https://raw.githack.com/793-pixel/e-rekon-bmd/${FRONTEND_COMMIT}/`;
const CSP = [
  "default-src 'self'",
  "base-uri https://raw.githack.com",
  "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://raw.githack.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com https://raw.githack.com",
  "font-src 'self' https://fonts.gstatic.com data:",
  "img-src 'self' https://raw.githack.com https://raw.githubusercontent.com data: blob:",
  "connect-src 'self' https://cdctygruztogbklmjtne.supabase.co",
  "object-src 'none'",
  "form-action 'self'",
  "frame-src 'none'",
].join("; ");

Deno.serve(async (req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", {
      status: 405,
      headers: { "Allow": "GET, HEAD", "Cache-Control": "no-store" },
    });
  }
  try {
    const upstream = await fetch(FRONTEND_RAW, { headers: { "Accept": "text/html" } });
    if (!upstream.ok) {
      return new Response("Frontend preview tidak dapat dimuat.", {
        status: 502,
        headers: { "Cache-Control": "no-store" },
      });
    }
    let html = await upstream.text();
    html = html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/i, "");
    html = html.replace(/<head([^>]*)>/i, (head) =>
      head + `<base href="${FRONTEND_BASE}"><meta http-equiv="Content-Security-Policy" content="${CSP}">`
    );
    const headers = new Headers({
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy": CSP,
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "strict-origin-when-cross-origin",
    });
    return new Response(req.method === "HEAD" ? null : html, { status: 200, headers });
  } catch (_error) {
    return new Response("Gagal menghubungi sumber frontend preview.", {
      status: 502,
      headers: { "Cache-Control": "no-store" },
    });
  }
});
