# Serah terima

- Repo: ilmanakbareffendi/portal-cedc (publik, GitHub Pages dari branch main, folder akar).
- URL aplikasi: https://ilmanakbareffendi.github.io/portal-cedc/
- Portal sumber: web app Apps Script "Portal Program Kerja CEDC" di akun pusatkarir@unprimdn.ac.id. URL /exec di `assets/js/config.js`. Bila deployment diganti (URL berubah), ubah `PORTAL_URL` lalu naikkan `VERSI` di sw.js.
- Ketergantungan di sisi portal: `doGet` dengan XFrameOptionsMode ALLOWALL dan skrip sinyal "siap" di Index.html (sumber UI portal: `portal-ui/js/13_bingkai.js`). Bila salah satunya hilang, aplikasi selalu jatuh ke tombol "Buka portal".
- Mengganti ikon: ubah `tools/ikon.svg`, jalankan `tools/render_ikon.cjs`, naikkan `VERSI` di sw.js.
- Akun: GitHub ilmanakbareffendi (aktifkan 2FA dan push protection). Tidak ada kredensial di repo.
