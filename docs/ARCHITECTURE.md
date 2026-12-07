# Arsitektur

```
GitHub Pages (repo ini, publik)            Google (akun pusatkarir)
index.html  ── iframe ──────────────────▶  script.google.com/.../exec  (Apps Script, deployment tetap)
  manifest, sw.js, ikon                       └─ iframe googleusercontent: UI portal (Index.html)
  ◀──────── postMessage {sumber:"portal-cedc", status:"siap"} ──┘
```

- Apps Script tidak bisa memasang manifest dan service worker, maka dibuat pembungkus ini.
- `doGet` portal memakai `setXFrameOptionsMode(ALLOWALL)` agar boleh dibingkai.
- UI portal mengirim `postMessage` ke `window.top` dengan targetOrigin `https://ilmanakbareffendi.github.io` setelah termuat. Pembungkus hanya menerima pesan dari asal `*.googleusercontent.com` atau `script.google.com` (`utils/perangkat.js`).
- Tanpa sinyal dalam 12 detik, pembungkus menawarkan "Buka portal" (navigasi penuh ke /exec). Ini jalan untuk pengguna yang belum login (halaman login Google menolak dibingkai) dan browser yang memblokir cookie pihak ketiga (Safari).
- Service worker hanya menyimpan berkas pembungkus. Isi portal tidak pernah di-cache.
- Penyimpanan lokal: hanya cap waktu "Nanti" untuk banner pasang. Tidak ada data pribadi.
