// Portal Program Kerja CEDC UNPRI, aplikasi mandiri. (c) 2026 CEDC UNPRI. All rights reserved.
// Titik masuk: service worker, banner pasang, pemberitahuan luring, lalu memulai aplikasi.
import { mulaiAplikasi } from "./components/mulai.js";
import { mulaiPasang } from "./components/pasang.js";
import { mulaiLuring } from "./components/luring.js";
import { perluMuatUlang } from "./utils/perangkat.js";

if ("serviceWorker" in navigator) {
  const sw = navigator.serviceWorker, adaPengendali = !!sw.controller;
  let reg = null, versiBaru = false, sembunyiSejak = 0;
  sw.register("sw.js").then((r) => { reg = r; }).catch(() => { /* tetap jalan tanpa mode luring */ });
  // Versi baru: service worker baru mengambil alih. Dipakai saat aplikasi dibuka lagi dari latar belakang.
  sw.addEventListener("controllerchange", () => { if (adaPengendali) versiBaru = true; });
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") { sembunyiSejak = Date.now(); return; }
    if (perluMuatUlang(versiBaru, sembunyiSejak ? Date.now() - sembunyiSejak : 0)) { location.reload(); return; }
    reg?.update().catch(() => {});
  });
}
try { mulaiLuring(); } catch { /* pemberitahuan luring tidak wajib */ }
try { mulaiPasang(); } catch { /* banner pasang tidak wajib */ }
mulaiAplikasi().catch((galat) => {
  const pembuka = document.querySelector("[data-pembuka]");
  pembuka?.classList.add("cadangan");
  const kartu = document.querySelector("[data-cadangan]");
  if (kartu) kartu.hidden = false;
  const detail = document.querySelector("[data-cadangan-detail]");
  if (detail) detail.textContent = String(galat?.message || galat);
});
