// Portal Program Kerja CEDC UNPRI, pembungkus aplikasi. (c) 2026 CEDC UNPRI. All rights reserved.
// Skrip biasa (bukan modul): jaring pengaman bila modul utama gagal dimuat sama sekali.
// Bila setelah 15 detik layar pembuka masih menutupi dan kartu cadangan belum tampil, kartu itu ditampilkan.
(function () {
  setTimeout(function () {
    var pembuka = document.querySelector("[data-pembuka]");
    var kartu = document.querySelector("[data-cadangan]");
    if (!pembuka || !kartu || pembuka.classList.contains("selesai") || pembuka.classList.contains("cadangan") || !kartu.hidden) return;
    var ulang = document.querySelector("[data-coba-lagi]");
    if (ulang) ulang.addEventListener("click", function () { location.reload(); });
    pembuka.classList.add("cadangan");
    kartu.hidden = false;
  }, 15000);
})();
