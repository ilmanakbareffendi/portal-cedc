// Portal Program Kerja CEDC UNPRI, aplikasi mandiri. (c) 2026 CEDC UNPRI. All rights reserved.
// Pemberitahuan saat koneksi putus. Data diperbarui otomatis oleh aplikasi saat koneksi kembali.
export function mulaiLuring() {
  const info = document.querySelector("[data-luring]");
  const segarkan = () => { info.hidden = navigator.onLine; };
  window.addEventListener("offline", segarkan);
  window.addEventListener("online", segarkan);
  segarkan();
}
