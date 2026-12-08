// Portal Program Kerja CEDC UNPRI, pembungkus aplikasi. (c) 2026 CEDC UNPRI. All rights reserved.
// "Masuk dengan Google" di aplikasi: membuka pemilih akun Google, menerima ID token saat kembali,
// dan menyimpan kunci sesi portal. Dipakai karena Apps Script selalu memakai akun bawaan browser,
// sedangkan di Chrome Android akun bawaan ditentukan HP (aplikasi terpasang tidak bisa ganti akun).
// Catatan keamanan: kunci sesi disimpan di localStorage (pengecualian standar CEDC, dicatat di docs/ARCHITECTURE.md):
// kunci itu bukan token Google, hanya bukti akun pilihan untuk portal, ditandatangani server dan berlaku 30 hari.
import { MASUK, KUNCI_SESI } from "../config.js";
import { buatUrlMasuk, bacaHasilMasuk, kunciSah, acak } from "../utils/masuk.js";

const SEMENTARA = "portal-cedc:masuk";

export const masukAktif = () => Boolean(MASUK.clientId);

/** Saat aplikasi dibuka: hasil pemilih akun (sekali) atau kunci yang tersimpan. */
export function sesiAwal() {
  if (!masukAktif()) return {};
  let simpan = null;
  try { simpan = JSON.parse(sessionStorage.getItem(SEMENTARA) || "null"); } catch { simpan = null; }
  const hasil = bacaHasilMasuk(location.hash, simpan?.state);
  if (hasil) {
    history.replaceState(null, "", location.pathname + location.search);
    try { sessionStorage.removeItem(SEMENTARA); } catch { /* abaikan */ }
    if (hasil.idt) return { idt: hasil.idt, nonce: simpan.nonce };
  }
  return { kunci: bacaKunci() };
}

/** Buka pemilih akun Google (seluruh aplikasi berpindah ke Google, lalu kembali). */
export function pilihAkun() {
  if (!masukAktif()) return false;
  const nonce = acak(), state = acak();
  try { sessionStorage.setItem(SEMENTARA, JSON.stringify({ nonce, state })); } catch { return false; }
  location.assign(buatUrlMasuk(MASUK, nonce, state));
  return true;
}

export function simpanKunci(k) { if (kunciSah(k)) try { localStorage.setItem(KUNCI_SESI, k); } catch { /* mode privat */ } }
export function lupakanKunci() { try { localStorage.removeItem(KUNCI_SESI); } catch { /* abaikan */ } }
function bacaKunci() { try { const k = localStorage.getItem(KUNCI_SESI); return kunciSah(k) ? k : ""; } catch { return ""; } }
