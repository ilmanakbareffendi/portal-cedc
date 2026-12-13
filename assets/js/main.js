// Portal Program Kerja CEDC UNPRI, aplikasi mandiri. (c) 2026 CEDC UNPRI. All rights reserved.
// Titik masuk: service worker, banner pasang, pemberitahuan luring, lalu memulai aplikasi.
import { mulaiAplikasi } from "./components/mulai.js";
import { mulaiPasang } from "./components/pasang.js";
import { mulaiLuring } from "./components/luring.js";

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => { /* tetap jalan tanpa mode luring */ });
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
