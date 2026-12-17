import { test } from "node:test";
import assert from "node:assert/strict";
import { modeAplikasi, perangkatIOS, browserDalamAplikasi, tundaBerlaku, asalPortal, bacaPesan, perluMuatUlang } from "../assets/js/utils/perangkat.js";

test("modeAplikasi", () => {
  assert.equal(modeAplikasi(true, undefined), true);
  assert.equal(modeAplikasi(false, true), true);
  assert.equal(modeAplikasi(false, undefined), false);
});

test("perangkatIOS", () => {
  assert.equal(perangkatIOS("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5), true);
  assert.equal(perangkatIOS("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5), true);
  assert.equal(perangkatIOS("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0), false);
  assert.equal(perangkatIOS("Mozilla/5.0 (Linux; Android 14)", 5), false);
});

test("browserDalamAplikasi", () => {
  assert.equal(browserDalamAplikasi("... WhatsApp/2.24 ..."), true);
  assert.equal(browserDalamAplikasi("Mozilla/5.0 Chrome/131"), false);
});

test("tundaBerlaku", () => {
  const hari = 86400000;
  assert.equal(tundaBerlaku(null, 10 * hari, 7), false);
  assert.equal(tundaBerlaku("abc", 10 * hari, 7), false);
  assert.equal(tundaBerlaku(String(5 * hari), 10 * hari, 7), true);
  assert.equal(tundaBerlaku(String(2 * hari), 10 * hari, 7), false);
});

test("asalPortal hanya menerima Google", () => {
  assert.equal(asalPortal("https://n-abc123-0lu-script.googleusercontent.com"), true);
  assert.equal(asalPortal("https://script.google.com"), true);
  assert.equal(asalPortal("https://googleusercontent.com.jahat.example"), false);
  assert.equal(asalPortal("http://n-abc-script.googleusercontent.com"), false);
  assert.equal(asalPortal("https://ilmanakbareffendi.github.io"), false);
});

test("bacaPesan", () => {
  const o = "https://n-abc-script.googleusercontent.com";
  assert.equal(bacaPesan(o, { sumber: "portal-cedc", status: "siap" }, "portal-cedc"), "siap");
  assert.equal(bacaPesan(o, { sumber: "portal-cedc", status: "akun" }, "portal-cedc"), "akun");
  assert.equal(bacaPesan(o, { sumber: "lain", status: "siap" }, "portal-cedc"), null);
  assert.equal(bacaPesan(o, "siap", "portal-cedc"), null);
  assert.equal(bacaPesan("https://jahat.example", { sumber: "portal-cedc", status: "siap" }, "portal-cedc"), null);
});

test("teksTunggu", async () => {
  const { teksTunggu } = await import("../assets/js/utils/perangkat.js");
  assert.equal(teksTunggu(0), "Menghubungkan ke Google…");
  assert.equal(teksTunggu(3000), "Memuat agenda hari ini…");
  assert.equal(teksTunggu(8000), "Menyiapkan laporan unit…");
  assert.equal(teksTunggu(11000), "Hampir siap…");
});

test("perluMuatUlang: hanya versi baru dan setelah 30 detik di latar belakang", () => {
  assert.equal(perluMuatUlang(true, 31000), true);
  assert.equal(perluMuatUlang(true, 5000), false, "isian yang baru ditinggal sebentar tidak hilang");
  assert.equal(perluMuatUlang(false, 600000), false);
  assert.equal(perluMuatUlang(true, NaN), false);
});
