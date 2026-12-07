# Changelog

Format mengikuti Keep a Changelog; versi mengikuti SemVer.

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
