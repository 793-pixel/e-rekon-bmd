const CACHE_NAME = "erekon-preview-shell-v1";
const APP_SHELL = [
  "./",
  "./index.html",
  "./style.css",
  "./script.js",
  "./supabase-config.js",
  "./supabase-api.js",
  "./manifest.webmanifest",
  "./assets/bkad-roof-favicon.png",
  "./assets/bkad-browser-favicon.png",
  "./assets/e-rekon-app-icon.svg",
  "./assets/logo-spn.png",
  "./assets/bukit.jpg",
  "./assets/Bukit-Khayangan2.jpg",
  "./assets/login-building.jpg",
  "./assets/image.png"
];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(APP_SHELL.map(async path => {
      try {
        const response = await fetch(path, { cache: "reload" });
        if (response.ok && response.type === "basic") {
          await cache.put(path, response);
        }
      } catch (_) {}
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("erekon-preview-shell-") && key !== CACHE_NAME).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept or cache API/data requests. Only same-origin app shell files
  // are eligible, so Supabase authentication and records always go to the network.
  const path = url.pathname;
  const allowed = /\.(?:html|css|js|webmanifest|png|svg|jpe?g|woff2?)$/i.test(path) ||
    path.endsWith("/e-rekon-bmd/") || path.endsWith("/");
  if (!allowed) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const response = await fetch(request);
      if (response.ok && response.type === "basic") {
        await cache.put(request, response.clone());
      }
      return response;
    } catch (_) {
      const cached = await cache.match(request) || await cache.match("./index.html");
      return cached || Response.error();
    }
  })());
});
