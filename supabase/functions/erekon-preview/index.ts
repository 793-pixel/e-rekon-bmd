// E-REKON BMD preview host.
// Static files are published into a dedicated public Storage bucket so the
// browser receives their real MIME types on the project-owned Supabase origin.
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SOURCE_SHA = "8880f5e434b9434ea28b817e8dc5599575cf39c4";
const SOURCE_BASE = "https://raw.githubusercontent.com/793-pixel/e-rekon-bmd/" + SOURCE_SHA + "/";
const PREFIX = "/functions/v1/erekon-preview";
const BUCKET = "erekon-preview-static";
const ASSETS = [
  { path: "index.html", mime: "text/html" },
  { path: "script.js", mime: "text/javascript" },
  { path: "style.css", mime: "text/css" },
  { path: "supabase-api.js", mime: "text/javascript" },
  { path: "supabase-config.js", mime: "text/javascript" },
  { path: "assets/logo-spn.png", mime: "image/png" },
];

function assetPath(pathname: string): string | null {
  const suffix = pathname.startsWith(PREFIX) ? pathname.slice(PREFIX.length) : "/";
  let decoded: string;
  try {
    decoded = decodeURIComponent(suffix || "/");
  } catch {
    return null;
  }
  const path = decoded.replace(/^\/+/, "") || "index.html";
  if (path.includes("\\") || path.split("/").some((part) => !part || part === "." || part === "..")) return null;
  const allowed = new Set([...ASSETS.map((asset) => asset.path), "version.txt"]);
  return allowed.has(path) ? path : null;
}

function publicObjectUrl(path: string): string {
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  return SUPABASE_URL + "/storage/v1/object/public/" + BUCKET + "/" + encoded;
}

async function uploadObject(path: string, mime: string, body: BodyInit): Promise<void> {
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  const response = await fetch(SUPABASE_URL + "/storage/v1/object/" + BUCKET + "/" + encoded, {
    method: "POST",
    headers: {
      "Authorization": "Bearer " + SERVICE_KEY,
      "apikey": SERVICE_KEY,
      "Content-Type": mime,
      "Cache-Control": path === "index.html" ? "no-store" : "public, max-age=300",
      "x-upsert": "true",
    },
    body,
  });
  if (!response.ok) {
    const detail = await response.text();
    throw new Error("Storage upload failed for " + path + ": " + response.status + " " + detail.slice(0, 300));
  }
}

async function ensurePublished(): Promise<void> {
  const marker = await fetch(publicObjectUrl("version.txt"), { cache: "no-store" });
  if (marker.ok && (await marker.text()).trim() === SOURCE_SHA) return;

  const csp = "default-src 'self'; script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'";
  for (const asset of ASSETS) {
    const source = await fetch(SOURCE_BASE + asset.path);
    if (!source.ok) throw new Error("Preview source missing: " + asset.path + " (" + source.status + ")");
    if (asset.path === "index.html") {
      let html = await source.text();
      const securityMeta = '<meta http-equiv="Content-Security-Policy" content="' + csp + '">';
      html = html.replace("</head>", securityMeta + '\n</head>');
      await uploadObject(asset.path, asset.mime, html);
    } else {
      await uploadObject(asset.path, asset.mime, await source.arrayBuffer());
    }
  }
  await uploadObject("version.txt", "text/plain", SOURCE_SHA);
}

Deno.serve(async (req: Request) => {
  if (req.method !== "GET" && req.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { "Allow": "GET, HEAD" } });
  }
  const path = assetPath(new URL(req.url).pathname);
  if (!path) return new Response("Not Found", { status: 404 });
  if (!SUPABASE_URL || !SERVICE_KEY) {
    return new Response("Preview storage is not configured.", { status: 503 });
  }
  try {
    await ensurePublished();
    return Response.redirect(publicObjectUrl(path) + "?v=" + SOURCE_SHA, 302);
  } catch (error) {
    console.error("E-REKON preview publish error:", error);
    return new Response("Preview is temporarily unavailable.", {
      status: 502,
      headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
    });
  }
});
