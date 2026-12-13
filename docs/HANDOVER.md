# Serah terima

- Repo: ilmanakbareffendi/portal-cedc (publik, GitHub Pages dari branch main, folder akar).
- URL aplikasi: https://ilmanakbareffendi.github.io/portal-cedc/
- UI (assets/app/, index.html) adalah HASIL BANGUN dari folder privat `server/sumber` (portal-ui + pwa/index.tpl.html): `node tools/build_pwa.cjs <jalur repo ini>`. Ubah tampilan di sumber, bangun ulang, naikkan `VERSI` di sw.js.
- API: deployment Apps Script TERPISAH (Execute as Me, Anyone) dari proyek "Portal Program Kerja CEDC" di akun pusatkarir@unprimdn.ac.id. URL di `assets/js/config.js` (`API_URL`). Kode server: server/sumber/t2/Api.gs. Bila URL berubah, ubah `API_URL` dan naikkan `VERSI`. Menambah metode data: tambah di `API.metode` (Api.gs) dan `apiPanggil_`.
- Masuk dengan Google: client ID di config.js (`MASUK`) dan `MASUK_CLIENT_ID` di Masuk.gs; asal dan redirect OAuth = https://ilmanakbareffendi.github.io/portal-cedc/.
- Mengganti ikon: ubah `tools/ikon.svg`, jalankan `tools/render_ikon.cjs`, naikkan `VERSI` di sw.js.
- Akun: GitHub ilmanakbareffendi (aktifkan 2FA dan push protection). Tidak ada kredensial di repo.
