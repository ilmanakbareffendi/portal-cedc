# Changelog

Format mengikuti Keep a Changelog; versi mengikuti SemVer.

## [1.3.0] - 2026-12-08
### Changed
- Layar pembuka baru (mockup disetujui Ilman): A kilau tenang (ikon, bintang ungu berkelip) sekejap, lalu B kerangka Hari ini dengan kilap sampai portal siap; teks status berganti menurut lama menunggu (`teksTunggu`). CSS di `assets/css/pembuka.css`. VERSI v1.3.0.

## [1.2.0] - 2026-12-08
### Added
- Masuk dengan Google di aplikasi (`components/masuk.js`, `utils/masuk.js`): pemilih akun Google untuk akun @unprimdn.ac.id, ID token diperiksa portal (v15), kunci sesi 30 hari. Aktif setelah `MASUK.clientId` di config.js diisi. Pesan baru dari portal: kunci, lupa, masuk, keluar.
### Changed
- Ikon baru: halaman kalender bergaya flat (bingkai Purple System, sudut terlipat), tulisan CEDC, kilau bintang ungu. Dipakai untuk ikon pasang, pintasan, favicon, dan layar pembuka.
- Service worker cache dulu lalu perbarui di belakang: layar pembuka tampil seketika walau sinyal lemah (VERSI v1.2.0).
- Preconnect ke script.google.com.

## [1.1.0] - 2026-12-08
### Fixed
- Setelah Keluar atau ganti akun dari portal (pesan "akun"), portal dimuat ulang saat aplikasi aktif lagi, sehingga tidak tertinggal di akun lama. Perlu portal versi 15.

## [1.0.0] - 2026-12-07
### Added
- Pembungkus aplikasi (PWA) untuk Portal Program Kerja CEDC UNPRI: manifest, service worker, ikon, gambar Open Graph.
- Layar pembuka bergaya varian C dan portal Apps Script di dalam iframe, dengan sinyal "siap" dari portal.
- Jalan cadangan "Buka portal" di jendela penuh bila portal tidak tampil dalam 12 detik (belum login, cookie diblokir).
- Banner "Pasang Portal CEDC" (dialog pasang bawaan Chrome/Edge), petunjuk Bagikan lalu Tambahkan ke Layar Utama di iPhone/iPad, dan petunjuk membuka di browser untuk WhatsApp.
- Pemberitahuan luring dan muat ulang otomatis saat koneksi kembali.
