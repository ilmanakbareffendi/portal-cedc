// Portal Program Kerja CEDC UNPRI, aplikasi mandiri. (c) 2026 CEDC UNPRI. All rights reserved.
// Fungsi murni untuk data terakhir yang disimpan di HP (agar aplikasi tampil seketika). Diuji di tests/cache.test.mjs.
// Data hanya milik akun yang masuk, ikut terhapus saat Keluar atau kunci dibuang.

export const MAKS_HARI = 14;

/** Email dari kunci sesi (bagian pertama base64url "email|kedaluwarsa"). Hanya untuk kunci penyimpanan, bukan pemeriksaan keamanan. */
export function emailDariKunci(kunci) {
  try {
    const b = String(kunci || "").split(".")[0].replace(/-/g, "+").replace(/_/g, "/");
    const isi = atob(b + "===".slice((b.length + 3) % 4));
    const e = new TextDecoder().decode(Uint8Array.from(isi, (c) => c.charCodeAt(0))).split("|")[0].toLowerCase();
    return /^[a-z0-9._%+-]+@[a-z0-9.-]+$/.test(e) ? e : "";
  } catch { return ""; }
}

/** Bentuk data awal dari API (sesi, catatan, laporan). */
export function awalSah(d) {
  return Boolean(d && typeof d === "object" && d.session && typeof d.session === "object" && Array.isArray(d.session.units) &&
    Array.isArray(d.records) && Array.isArray(d.reports));
}

export function bungkus(email, data, sekarang) {
  return JSON.stringify({ v: 1, email, t: sekarang, data });
}

/** Data tersimpan bila milik email ini, belum lewat batas hari, dan bentuknya sah; selain itu null. Hasil diberi ok:true. */
export function bacaCache(teks, email, sekarang, maksHari = MAKS_HARI) {
  if (!teks || !email) return null;
  let c;
  try { c = JSON.parse(teks); } catch { return null; }
  if (!c || c.v !== 1 || c.email !== email || !Number.isFinite(c.t)) return null;
  if (sekarang - c.t > maksHari * 86400000 || c.t > sekarang + 86400000) return null;
  return awalSah(c.data) ? { ...c.data, ok: true } : null;
}
