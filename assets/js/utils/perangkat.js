// Portal Program Kerja CEDC UNPRI, pembungkus aplikasi. (c) 2026 CEDC UNPRI. All rights reserved.
// Fungsi murni untuk mengenali perangkat, mode aplikasi, dan pesan portal. Diuji di tests/.

/** true bila halaman berjalan sebagai aplikasi terpasang. */
export function modeAplikasi(cocokStandalone, navigatorStandalone) {
  return Boolean(cocokStandalone || navigatorStandalone);
}

/** true untuk iPhone/iPad (iPadOS melapor sebagai Mac dengan layar sentuh). */
export function perangkatIOS(ua, maxTouchPoints) {
  if (/iPhone|iPad|iPod/i.test(ua)) return true;
  return /Macintosh/i.test(ua) && Number(maxTouchPoints) > 1;
}

/** true untuk browser dalam aplikasi (WhatsApp, Instagram, Facebook) yang tidak bisa memasang aplikasi. */
export function browserDalamAplikasi(ua) {
  return /FBAN|FBAV|Instagram|WhatsApp|Line\//i.test(ua);
}

/** true bila penundaan banner (cap waktu ms) masih berlaku. */
export function tundaBerlaku(capWaktu, sekarang, hari) {
  const t = Number(capWaktu);
  if (!Number.isFinite(t) || t <= 0) return false;
  return sekarang - t < hari * 86400000;
}

/** true bila asal pesan adalah halaman Apps Script. */
export function asalPortal(origin) {
  return /^https:\/\/([a-z0-9-]+\.)*googleusercontent\.com$/i.test(String(origin)) ||
    String(origin) === "https://script.google.com";
}

/** Membaca pesan dari portal. Mengembalikan status ("siap") atau null bila bukan pesan portal. */
export function bacaPesan(origin, data, sumber) {
  if (!asalPortal(origin) || !data || typeof data !== "object") return null;
  if (data.sumber !== sumber || typeof data.status !== "string") return null;
  return data.status;
}

/** Teks status layar pembuka menurut lama menunggu (md), agar tunggu panjang tidak terasa macet. */
export function teksTunggu(ms) {
  if (ms < 2500) return "Menghubungkan ke Google…";
  if (ms < 6000) return "Memuat agenda hari ini…";
  if (ms < 10000) return "Menyiapkan laporan unit…";
  return "Hampir siap…";
}

/**
 * Muat ulang otomatis setelah versi baru aplikasi terpasang? Hanya bila service worker baru sudah mengambil alih
 * (ada versi baru) dan aplikasi baru kembali dari latar belakang setelah minimal 30 dtk, agar isian yang sedang
 * diketik tidak hilang. Di Android, aplikasi terpasang jarang benar-benar tertutup, jadi tanpa ini versi lama terus dipakai.
 */
export function perluMuatUlang(adaVersiBaru, lamaTersembunyiMs) {
  return !!adaVersiBaru && Number(lamaTersembunyiMs) >= 30000;
}
