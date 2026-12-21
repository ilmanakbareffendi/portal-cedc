// Portal Program Kerja CEDC UNPRI, aplikasi mandiri. (c) 2026 CEDC UNPRI. All rights reserved.
// Memulai aplikasi: Masuk dengan Google (kunci sesi), data terakhir dari perangkat, lalu memuat UI portal.
// UI portal membaca window.PORTAL_BOOT (lihat portal-ui/js/02_data.js, 12_mulai.js, 13_bingkai.js).
import { BERKAS_APP, KUNCI_DATA, PORTAL_URL } from "../config.js";
import { panggilApi, pasangTiruanGoogle } from "./api.js";
import { sesiAwal, pilihAkun, simpanKunci, lupakanKunci, masukAktif } from "./masuk.js";
import { galatKunci } from "../utils/api.js";
import { emailDariKunci, bungkus, bacaCache } from "../utils/cache.js";

const $ = (s) => document.querySelector(s);

function tampilKartu(nama, pesan) {
  const pembuka = $("[data-pembuka]");
  pembuka.classList.remove("selesai");
  pembuka.classList.add("cadangan");
  pembuka.setAttribute("aria-busy", "false");
  $("[data-masuk]").hidden = nama !== "masuk";
  $("[data-cadangan]").hidden = nama !== "cadangan";
  if (nama === "masuk" && pesan) $("[data-masuk-pesan]").textContent = pesan;
  if (nama === "cadangan") $("[data-cadangan-detail]").textContent = pesan || "Server tidak menjawab.";
}
const sembunyikanPembuka = () => {
  const p = $("[data-pembuka]");
  p.setAttribute("aria-busy", "false");
  p.classList.add("selesai");
};
function bacaData() { try { return localStorage.getItem(KUNCI_DATA); } catch { return null; } }
function hapusData() {
  try {
    localStorage.removeItem(KUNCI_DATA);
    const hapus = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && k.startsWith("cedc-draft:")) hapus.push(k);
    }
    hapus.forEach((k) => localStorage.removeItem(k));
  } catch { /* abaikan */ }
}
function muatSkrip(daftar) {
  return Promise.all(daftar.map((src) => new Promise((ok, gagal) => {
    const s = document.createElement("script");
    s.src = src; s.async = false; // async=false: dijalankan sesuai urutan
    s.onload = ok; s.onerror = () => gagal(new Error("Berkas aplikasi gagal dimuat (" + src + "). Periksa internet lalu coba lagi."));
    document.head.append(s);
  })));
}

function jalankan(kunci) {
  const email = emailDariKunci(kunci);
  window.PORTAL_BOOT = {
    kunci,
    awal: bacaCache(bacaData(), email, Date.now()),
    segar: async () => {
      try { return await panggilApi({ m: "awal", k: kunci }); }
      catch (galat) { if (galatKunci(galat.message)) window.PORTAL_BOOT.pesan("habis"); throw galat; }
    },
    simpan: (d) => { try { const { ok, ...isi } = d; localStorage.setItem(KUNCI_DATA, bungkus(email, isi, Date.now())); } catch { /* penyimpanan penuh atau mode privat */ } },
    pesan: (status) => {
      if (status === "siap") sembunyikanPembuka();
      else if (status === "masuk") pilihAkun();
      else if (status === "keluar") { lupakanKunci(); hapusData(); tampilKartu("masuk", "Anda sudah keluar. Masuk lagi dengan akun Google UNPRI."); }
      else if (status === "habis") { lupakanKunci(); hapusData(); tampilKartu("masuk", "Sesi masuk berakhir. Masuk lagi dengan akun Google UNPRI."); }
    }
  };
  pasangTiruanGoogle();
  return muatSkrip(BERKAS_APP).catch((galat) => tampilKartu("cadangan", galat.message));
}

export async function mulaiAplikasi() {
  $("[data-buka-penuh]").href = PORTAL_URL;
  $("[data-coba-lagi]").addEventListener("click", () => location.reload());
  $("[data-masuk-tombol]").addEventListener("click", () => { if (!pilihAkun()) tampilKartu("cadangan", "Peramban menolak halaman masuk Google."); });
  if (!masukAktif()) return tampilKartu("cadangan", "Masuk dengan Google belum diatur.");
  const sesi = sesiAwal(); // {idt, nonce} sekali sesudah memilih akun, atau {kunci}
  let kunci = sesi.kunci || "";
  if (sesi.idt) {
    $("[data-status]").textContent = "Memeriksa akun Anda…";
    try {
      const r = await panggilApi({ m: "masuk", idt: sesi.idt, n: sesi.nonce });
      kunci = r.kunci; simpanKunci(kunci);
    } catch (galat) { return tampilKartu("masuk", galat.message.replace(/^KUNCI:\s*/, "")); }
  }
  if (!kunci) return tampilKartu("masuk");
  return jalankan(kunci);
}
