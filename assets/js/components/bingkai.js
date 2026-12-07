// Portal Program Kerja CEDC UNPRI, pembungkus aplikasi. (c) 2026 CEDC UNPRI. All rights reserved.
// Memuat portal Apps Script di dalam iframe dan menyiapkan jalan cadangan bila tidak tampil.
import { PORTAL_URL, BATAS_TUNGGU_MS, SUMBER_PESAN } from "../config.js";
import { bacaPesan } from "../utils/perangkat.js";
import { urlPortal, kunciSah } from "../utils/masuk.js";
import { sesiAwal, pilihAkun, simpanKunci, lupakanKunci } from "./masuk.js";

const $ = (s) => document.querySelector(s);

export function mulaiBingkai() {
  const iframe = $("[data-portal]");
  const pembuka = $("[data-pembuka]");
  let pewaktu = 0;
  let siap = false;
  let sesi = sesiAwal(); // {idt, nonce} sekali sesudah memilih akun, atau {kunci}

  const tampilkanCadangan = () => {
    if (siap) return;
    $("[data-status]").hidden = true;
    $("[data-muat]").hidden = true;
    $("[data-cadangan]").hidden = false;
  };

  const muat = () => {
    siap = false;
    pembuka.classList.remove("selesai");
    $("[data-status]").hidden = false;
    $("[data-muat]").hidden = false;
    $("[data-cadangan]").hidden = true;
    iframe.src = urlPortal(PORTAL_URL, sesi);
    clearTimeout(pewaktu);
    pewaktu = setTimeout(tampilkanCadangan, BATAS_TUNGGU_MS);
  };

  // "akun": pengguna menekan Keluar atau ganti akun; Google terbuka di tab terpisah.
  // Saat aplikasi aktif lagi, portal dimuat ulang agar memakai akun yang baru.
  let gantiAkun = false;
  window.addEventListener("message", (e) => {
    const status = bacaPesan(e.origin, e.data, SUMBER_PESAN);
    if (status === "akun") { gantiAkun = true; return; }
    if (status === "kunci" && kunciSah(e.data.kunci)) { simpanKunci(e.data.kunci); sesi = { kunci: e.data.kunci }; return; }
    if (status === "lupa") { lupakanKunci(); sesi = {}; return; }
    if (status === "masuk") { pilihAkun(); return; }
    if (status === "keluar") { lupakanKunci(); sesi = {}; if (!pilihAkun()) muat(); return; }
    if (status !== "siap") return;
    siap = true;
    clearTimeout(pewaktu);
    pembuka.classList.add("selesai");
  });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !gantiAkun) return;
    gantiAkun = false;
    muat();
  });

  $("[data-buka-penuh]").href = PORTAL_URL;
  $("[data-coba-lagi]").addEventListener("click", muat);
  muat();
  return { muatUlang: muat };
}
