// Portal Program Kerja CEDC UNPRI, pembungkus aplikasi. (c) 2026 CEDC UNPRI. All rights reserved.
// SEMUA konfigurasi pembungkus ada di sini. Tidak ada kunci rahasia.

// URL web app Apps Script (deployment tetap, versi baru tidak mengubah URL).
export const PORTAL_URL =
  "https://script.google.com/a/macros/unprimdn.ac.id/s/AKfycbzeZJ-TomUOGPxB4maTggFQjMl1n7sxXFUOb596olevF9SBT1Rxn5ZbcroMwNZP1-Y5rg/exec";

// API data (Apps Script, deployment TERPISAH: Execute as Me, Anyone; kode: server/sumber/t2/Api.gs). Kosong = aplikasi menampilkan pesan.
// Bukan rahasia: tanpa kunci sesi yang sah (Masuk dengan Google, akun @unprimdn.ac.id) server menolak semua permintaan.
export const API_URL =
  "https://script.google.com/macros/s/AKfycbzr-GB2s1WaJTpEjBzryWrE3DJAyulXCUqT3ZR-mAwaWtV8iroTPCpy-eJG4eJAwIOLdA/exec";
// Batas menunggu jawaban API (md). Simpan ke Sheets bisa ~25 dtk.
export const BATAS_API_MS = 120000;
// Berkas aplikasi (hasil server/sumber/tools/build_pwa.cjs), dimuat berurutan oleh components/mulai.js.
export const BERKAS_APP = ["assets/app/model.js", "assets/app/calendar-pilot.js", "assets/app/app.js"];
// Data terakhir di perangkat (agar tampil seketika); dihapus saat Keluar.
export const KUNCI_DATA = "portal-cedc:data";

// Lama menunggu aplikasi tampil sebelum menawarkan jalan cadangan.
export const BATAS_TUNGGU_MS = 12000;

// Penanda pesan postMessage dari portal (lihat docs/ARCHITECTURE.md).
export const SUMBER_PESAN = "portal-cedc";

// Banner pasang yang ditutup dengan "Nanti" muncul lagi setelah sekian hari.
export const KUNCI_TUNDA = "portal-cedc:pasang-nanti";
export const TUNDA_HARI = 7;

// Masuk dengan Google di aplikasi (v1.2.0): pilih akun UNPRI mana pun, bukan akun bawaan browser.
// clientId = OAuth Client ID publik (bukan rahasia). Kosong = fitur mati, portal memakai akun browser.
export const MASUK = {
  clientId: "574665100174-ovlqq6thru0tj0v4k71f12g20m7o9ekt.apps.googleusercontent.com",
  domain: "unprimdn.ac.id",
  kembali: "https://ilmanakbareffendi.github.io/portal-cedc/"
};
// Kunci sesi portal (bukan token Google; hanya bukti akun pilihan di portal, berlaku 30 hari).
export const KUNCI_SESI = "portal-cedc:sesi";
