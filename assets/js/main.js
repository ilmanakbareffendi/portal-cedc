// Portal Program Kerja CEDC UNPRI, pembungkus aplikasi. (c) 2026 CEDC UNPRI. All rights reserved.
// Titik masuk: daftarkan service worker, muat portal, siapkan banner pasang.
import { mulaiBingkai } from "./components/bingkai.js";
import { mulaiPasang } from "./components/pasang.js";
import { mulaiLuring } from "./components/luring.js";

if ("serviceWorker" in navigator) {
  navigator.serviceWorker.register("sw.js").catch(() => { /* tetap jalan tanpa mode luring */ });
}

const bingkai = mulaiBingkai();
mulaiPasang();
mulaiLuring(bingkai.muatUlang);
