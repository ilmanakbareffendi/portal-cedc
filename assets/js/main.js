// Portal Program Kerja CEDC UNPRI, pembungkus aplikasi. (c) 2026 CEDC UNPRI. All rights reserved.
// Titik masuk: daftarkan service worker, muat portal, siapkan banner pasang.
import { mulaiBingkai } from "./components/bingkai.js";
import { mulaiPasang } from "./components/pasang.js";
import { mulaiLuring } from "./components/luring.js";
import { PORTAL_URL } from "./config.js";

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => { /* tetap jalan tanpa mode luring */ });
}

// Bila kerangka gagal dimulai (mis. berkas lama dan baru tercampur), jangan biarkan layar pembuka menutupi semuanya:
// tampilkan pilihan "Buka portal" dan "Coba lagi" (muat ulang halaman).
function selamatkan() {
  const pembuka = document.querySelector("[data-pembuka]");
  const kartu = document.querySelector("[data-cadangan]");
  const buka = document.querySelector("[data-buka-penuh]");
  if (buka) buka.href = PORTAL_URL;
  document.querySelector("[data-coba-lagi]")?.addEventListener("click", () => location.reload());
  pembuka?.classList.add("cadangan");
  if (kartu) kartu.hidden = false;
}

try {
  const bingkai = mulaiBingkai();
  mulaiLuring(bingkai.muatUlang);
} catch (galat) {
  selamatkan();
}
try { mulaiPasang(); } catch { /* banner pasang tidak wajib */ }
