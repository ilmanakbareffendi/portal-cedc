# CLAUDE.md
## Tentang project
Portal CEDC (aplikasi mandiri, PWA): tampilan Portal Program Kerja CEDC UNPRI dilayani langsung dari GitHub Pages (tanpa iframe) dan mengambil data lewat API JSON Apps Script. Sejak v2.0.0.
Pemilik: Pusat Pengembangan Karir dan Kewirausahaan (CEDC) UNPRI.

Repo ini PUBLIK. Isinya tampilan dan kerangka: tidak ada data, kunci, atau kode server portal.
Portal sendiri (data, login, izin unit) tetap di Apps Script akun pusatkarir@unprimdn.ac.id.

## Struktur
  index.html                  HASIL BANGUN (server/sumber/tools/build_pwa.cjs): markup portal, layar pembuka, kartu masuk, banner pasang
  manifest.webmanifest, sw.js manifest PWA dan service worker (cache kerangka saja)
  assets/app/                 HASIL BANGUN: app.css, app.js, model.js, calendar-pilot.js (UI portal). JANGAN diedit di sini
  assets/css/                 components.css, pembuka.css
  assets/js/main.js           titik masuk
  assets/js/config.js         URL API, URL portal lama, client ID masuk, semua pengaturan
  assets/js/components/       mulai.js (masuk, data terakhir, muat UI), api.js (fetch + tiruan google.script.run), masuk.js, pasang.js, luring.js
  assets/js/utils/            perangkat.js, masuk.js, api.js, cache.js (fungsi murni, diuji)
  assets/img/                 ikon dan gambar Open Graph (dibuat tools/render_ikon.cjs dari tools/ikon.svg)
  tests/                      node --test
  docs/                       ARCHITECTURE.md, HANDOVER.md
## Aturan wajib
1. Cari dulu di utils/ dan components/ sebelum menulis fungsi baru.
2. Satu file satu tugas; > 500 baris wajib dipecah sebelum tambah fitur.
3. Tidak ada CSS/JS di HTML; tidak ada onclick="". Pengecualian tercatat: UI portal (assets/app/) memakai atribut style="" dinamis untuk warna unit, jadi CSP memakai style-src-attr 'unsafe-inline' (tanpa <style> sebaris).
4. Teks dinamis lewat textContent; innerHTML hanya template tetap.
5. Tidak ada secret key; konfigurasi hanya di config.js.
6. Ubah daftar KERANGKA dan VERSI di sw.js setiap menambah atau mengganti berkas.
7. Pustaka luar dikunci + integrity, atau di assets/vendor/.
8. Logika = fungsi murni + test di tests/.
9. Kerja di branch; catat di CHANGELOG.md.
## Perintah
- Lokal: python3 -m http.server 8000
- Test: node --test tests/*.test.mjs
- Bangun UI: dari folder server/sumber (di luar repo ini): node tools/build_pwa.cjs
- Uji e2e (Chromium): REPO=<jalur repo> node tests/pwa_e2e.smoke.cjs (di server/sumber)
- Ikon: NODE_PATH=$(npm root -g) node tools/render_ikon.cjs
