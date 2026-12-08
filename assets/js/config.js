// Portal Program Kerja CEDC UNPRI, pembungkus aplikasi. (c) 2026 CEDC UNPRI. All rights reserved.
// SEMUA konfigurasi pembungkus ada di sini. Tidak ada kunci rahasia.

// URL web app Apps Script (deployment tetap, versi baru tidak mengubah URL).
export const PORTAL_URL =
  "https://script.google.com/a/macros/unprimdn.ac.id/s/AKfycbzeZJ-TomUOGPxB4maTggFQjMl1n7sxXFUOb596olevF9SBT1Rxn5ZbcroMwNZP1-Y5rg/exec";

// Lama menunggu sinyal "siap" dari portal sebelum menawarkan buka di jendela penuh.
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
