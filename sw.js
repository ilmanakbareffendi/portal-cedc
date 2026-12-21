// Portal Program Kerja CEDC UNPRI, pembungkus aplikasi. (c) 2026 CEDC UNPRI. All rights reserved.
// Menyimpan kerangka aplikasi agar terbuka cepat dan tetap tampil saat luring.
// Hanya berkas aplikasi. Data portal tidak lewat service worker (API lintas asal); data terakhir disimpan aplikasi sendiri di localStorage.
const VERSI = "portal-cedc-v2.15.0";
const KERANGKA = [
  "./", "index.html", "manifest.webmanifest",
  "assets/app/app.css", "assets/css/components.css", "assets/css/pembuka.css",
  "assets/app/model.js", "assets/app/calendar-pilot.js", "assets/app/app.js", "assets/app/suara-worklet.js",
  "assets/js/main.js", "assets/js/penyelamat.js", "assets/js/config.js",
  "assets/js/components/api.js", "assets/js/components/mulai.js", "assets/js/components/pasang.js", "assets/js/components/luring.js",
  "assets/js/components/masuk.js", "assets/js/utils/perangkat.js", "assets/js/utils/masuk.js", "assets/js/utils/api.js", "assets/js/utils/cache.js",
  "assets/img/logo-unpri.png", "assets/img/icon-192.png", "assets/img/icon-512.png", "assets/img/favicon.svg"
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
