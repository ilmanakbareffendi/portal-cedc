// Portal Program Kerja CEDC UNPRI, pembungkus aplikasi. (c) 2026 CEDC UNPRI. All rights reserved.
// Pemberitahuan saat koneksi putus, dan muat ulang portal saat koneksi kembali.
export function mulaiLuring(muatUlang) {
  const info = document.querySelector("[data-luring]");
  const segarkan = () => { info.hidden = navigator.onLine; };
  window.addEventListener("offline", segarkan);
  window.addEventListener("online", () => { segarkan(); muatUlang(); });
  segarkan();
}
