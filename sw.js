// Portal Program Kerja CEDC UNPRI, pembungkus aplikasi. (c) 2026 CEDC UNPRI. All rights reserved.
// Menyimpan kerangka aplikasi agar terbuka cepat dan tetap tampil saat luring.
// Data portal tidak pernah disimpan: portal dimuat langsung dari Google di dalam iframe.
const VERSI = "portal-cedc-v1.1.0";
const KERANGKA = [
  "./", "index.html", "manifest.webmanifest",
  "assets/css/base.css", "assets/css/components.css",
  "assets/js/main.js", "assets/js/config.js",
  "assets/js/components/bingkai.js", "assets/js/components/pasang.js", "assets/js/components/luring.js",
  "assets/js/utils/perangkat.js",
  "assets/img/icon-192.png", "assets/img/icon-512.png", "assets/img/favicon.svg"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSI).then((c) => c.addAll(KERANGKA)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((k) => Promise.all(k.filter((n) => n !== VERSI).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

// Jaringan dulu (selalu versi terbaru), cache bila luring. Hanya untuk berkas di situs ini.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        if (r.ok) { const salin = r.clone(); caches.open(VERSI).then((c) => c.put(e.request, salin)); }
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true })
        .then((r) => r || (e.request.mode === "navigate" ? caches.match("index.html") : Response.error())))
  );
});
