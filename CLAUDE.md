# CLAUDE.md
## Tentang project
Portal CEDC (pembungkus aplikasi): membuat Portal Program Kerja CEDC UNPRI (web app Google Apps Script) bisa dipasang sebagai aplikasi (PWA) dari GitHub Pages.
Pemilik: Pusat Pengembangan Karir dan Kewirausahaan (CEDC) UNPRI.

Repo ini PUBLIK. Isinya hanya kerangka: tidak ada data, kunci, atau kode server portal.
Portal sendiri (data, login, izin unit) tetap di Apps Script akun pusatkarir@unprimdn.ac.id.

## Struktur
  index.html                  markup: iframe portal, layar pembuka, banner pasang
  manifest.webmanifest, sw.js manifest PWA dan service worker (cache kerangka saja)
  assets/css/                 base.css (token varian C), components.css
  assets/js/main.js           titik masuk
  assets/js/config.js         URL /exec portal dan semua pengaturan
  assets/js/components/       bingkai.js, pasang.js, luring.js
  assets/js/utils/            perangkat.js (fungsi murni, diuji)
  assets/img/                 ikon dan gambar Open Graph (dibuat tools/render_ikon.cjs dari tools/ikon.svg)
  tests/                      node --test
  docs/                       ARCHITECTURE.md, HANDOVER.md
## Aturan wajib
1. Cari dulu di utils/ dan components/ sebelum menulis fungsi baru.
2. Satu file satu tugas; > 500 baris wajib dipecah sebelum tambah fitur.
3. Tidak ada CSS/JS di HTML; tidak ada style="" atau onclick="".
4. Teks dinamis lewat textContent; innerHTML hanya template tetap.
5. Tidak ada secret key; konfigurasi hanya di config.js.
6. Ubah daftar KERANGKA dan VERSI di sw.js setiap menambah atau mengganti berkas.
7. Pustaka luar dikunci + integrity, atau di assets/vendor/.
8. Logika = fungsi murni + test di tests/.
9. Kerja di branch; catat di CHANGELOG.md.
## Perintah
- Lokal: python3 -m http.server 8000
- Test: node --test tests/*.test.mjs
- Ikon: NODE_PATH=$(npm root -g) node tools/render_ikon.cjs
