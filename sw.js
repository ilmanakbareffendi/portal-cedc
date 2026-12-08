// Portal Program Kerja CEDC UNPRI, pembungkus aplikasi. (c) 2026 CEDC UNPRI. All rights reserved.
// Menyimpan kerangka aplikasi agar terbuka cepat dan tetap tampil saat luring.
// Data portal tidak pernah disimpan: portal dimuat langsung dari Google di dalam iframe.
const VERSI = "portal-cedc-v1.3.1";
const KERANGKA = [
  "./", "index.html", "manifest.webmanifest",
  "assets/css/base.css", "assets/css/components.css", "assets/css/pembuka.css",
  "assets/js/main.js", "assets/js/penyelamat.js", "assets/js/config.js",
  "assets/js/components/bingkai.js", "assets/js/components/pasang.js", "assets/js/components/luring.js",
  "assets/js/components/masuk.js", "assets/js/utils/perangkat.js", "assets/js/utils/masuk.js",
  "assets/img/icon-192.png", "assets/img/icon-512.png", "assets/img/favicon.svg"
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSI).then((c) => c.addAll(KERANGKA.map((u) => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((k) => Promise.all(k.filter((n) => n !== VERSI).map((n) => caches.delete(n))))
    .then(() => self.clients.claim()));
});

// Cache dulu, perbarui di belakang (stale-while-revalidate): layar pembuka tampil seketika walau sinyal lemah.
// Versi baru kerangka terpakai pada pembukaan berikutnya. Hanya untuk berkas di situs ini; portal Google tidak disimpan.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  e.respondWith(caches.open(VERSI).then(async (c) => {
    const simpanan = await c.match(e.request, { ignoreSearch: true });
    // no-cache: selalu tanya server (bukan cache HTTP browser), agar berkas lama dan baru tidak tercampur.
    const jaringan = fetch(new Request(url.href, { cache: "no-cache", credentials: "same-origin" }))
      .then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; })
      .catch(() => null);
    if (simpanan) { e.waitUntil(jaringan); return simpanan; }
    const r = await jaringan;
    if (r) return r;
    return (e.request.mode === "navigate" && await c.match("index.html")) || Response.error();
  }));
});
