// Portal Program Kerja CEDC UNPRI, pembungkus aplikasi. (c) 2026 CEDC UNPRI. All rights reserved.
// Banner "Pasang Portal CEDC": dialog pasang bawaan Chrome/Edge, petunjuk manual di iPhone/iPad.
import { KUNCI_TUNDA, TUNDA_HARI } from "../config.js";
import { modeAplikasi, perangkatIOS, browserDalamAplikasi, tundaBerlaku } from "../utils/perangkat.js";

const $ = (s) => document.querySelector(s);

function bacaTunda() {
  try { return localStorage.getItem(KUNCI_TUNDA); } catch { return null; }
}
function simpanTunda() {
  try { localStorage.setItem(KUNCI_TUNDA, String(Date.now())); } catch { /* mode privat */ }
}

function isiPetunjuk(teks) {
  const isi = $("[data-pasang-isi]");
  isi.replaceChildren();
  teks.forEach(([tebal, biasa]) => {
    if (tebal) { const b = document.createElement("b"); b.textContent = tebal; isi.append(b); }
    if (biasa) isi.append(document.createTextNode(biasa));
  });
}

export function mulaiPasang() {
  const banner = $("[data-pasang]");
  const tombolYa = $("[data-pasang-ya]");
  const terpasang = modeAplikasi(matchMedia("(display-mode: standalone)").matches, navigator.standalone);
  if (terpasang) return;

  const tutup = () => { banner.hidden = true; };
  const boleh = () => !tundaBerlaku(bacaTunda(), Date.now(), TUNDA_HARI);
  let tawaran = null;

  $("[data-pasang-nanti]").addEventListener("click", () => { simpanTunda(); tutup(); });

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    tawaran = e;
    if (boleh()) banner.hidden = false;
  });
  tombolYa.addEventListener("click", async () => {
    if (!tawaran) { tutup(); return; }
    tawaran.prompt();
    const { outcome } = await tawaran.userChoice;
    tawaran = null;
    if (outcome !== "accepted") simpanTunda();
    tutup();
  });
  window.addEventListener("appinstalled", tutup);

  const ua = navigator.userAgent;
  if (browserDalamAplikasi(ua) && boleh()) {
    isiPetunjuk([["", "Untuk memasang, buka tautan ini di "], [perangkatIOS(ua, navigator.maxTouchPoints) ? "Safari" : "Chrome", "."]]);
    tombolYa.hidden = true;
    banner.hidden = false;
  } else if (perangkatIOS(ua, navigator.maxTouchPoints) && boleh()) {
    isiPetunjuk([["", "Ketuk "], ["Bagikan", " lalu "], ["Tambahkan ke Layar Utama", "."]]);
    tombolYa.hidden = true;
    banner.hidden = false;
  }
}
