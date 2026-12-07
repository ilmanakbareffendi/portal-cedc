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

## Masuk dengan Google (v1.2.0, portal v15)
Apps Script selalu memakai akun bawaan browser. Di Chrome Android akun bawaan ditentukan HP, sehingga aplikasi terpasang tidak bisa berganti akun lewat Keluar.
1. Pembungkus membuka `accounts.google.com/o/oauth2/v2/auth` (response_type=id_token, prompt=select_account, hd=unprimdn.ac.id) dengan nonce dan state di sessionStorage.
2. Google kembali ke halaman ini dengan ID token di #fragmen. Pembungkus memuat portal dengan `?app=1&idt=…&n=…`.
3. Server portal (Masuk.gs) memeriksa token ke `oauth2.googleapis.com/tokeninfo` (aud, iss, hd, nonce, exp), lalu memberi kunci sesi HMAC 30 hari. Portal mengirim kunci ke pembungkus (pesan "kunci").
4. Pembukaan berikutnya memakai `?app=1&k=…`; setiap panggilan server membawa kunci. Kunci berakhir: portal mengirim "masuk".
Pengecualian standar CEDC: kunci sesi disimpan di localStorage. Kunci bukan token Google dan tidak memberi akses ke akun Google; hanya bukti akun pilihan untuk portal. Membatalkan semua kunci: hapus Script Property `PORTAL_RAHASIA`.
