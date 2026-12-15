const STORAGE_INDEX_URL = "https://cdctygruztogbklmjtne.supabase.co/storage/v1/object/public/erekon-preview/releases/b19fd7a0c4e5e9d2332380d52d3e4e196d06d4dc/index.html";
const STORAGE_BASE_URL = "https://cdctygruztogbklmjtne.supabase.co/storage/v1/object/public/erekon-preview/releases/b19fd7a0c4e5e9d2332380d52d3e4e196d06d4dc/";
const SESSION_PATH_PREFIX = "/functions/v1/erekon-preview";

Deno.serve(async (_req: Request) => {
  const upstream = await fetch(STORAGE_INDEX_URL, { cache: "no-store" });
  if (!upstream.ok) {
    return new Response("Preview frontend gagal dimuat dari penyimpanan.", {
      status: 502,
      headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  let html = await upstream.text();
  html = html.replace(
    "SESSION_STORAGE_PATH_PREFIX='/storage/v1/object/public/erekon-preview/releases/'",
    "SESSION_STORAGE_PATH_PREFIX='" + SESSION_PATH_PREFIX + "'",
  );
  if (!html.includes("SESSION_STORAGE_PATH_PREFIX='" + SESSION_PATH_PREFIX + "'") || !html.includes("</head>")) {
    return new Response("Versi frontend preview tidak cocok dengan konfigurasi sesi.", {
      status: 502,
      headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
    });
  }
  html = html.replace("</head>", '<base href="' + STORAGE_BASE_URL + '">\n</head>');

  const headers = new Headers();
  headers.set("content-type", "text/html; charset=utf-8");
  headers.set("cache-control", "no-store, max-age=0");
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set("x-erekon-preview", "html-proxy-v1");
  return new Response(html, { status: 200, headers });
});
