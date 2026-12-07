// Portal Program Kerja CEDC UNPRI, pembungkus aplikasi. (c) 2026 CEDC UNPRI. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { buatUrlMasuk, bacaHasilMasuk, kunciSah, urlPortal, acak } from "../assets/js/utils/masuk.js";

const cfg = { clientId: "cid.apps.googleusercontent.com", domain: "unprimdn.ac.id", kembali: "https://ilmanakbareffendi.github.io/portal-cedc/" };

test("buatUrlMasuk", () => {
  const u = new URL(buatUrlMasuk(cfg, "n1", "s1"));
  assert.equal(u.origin + u.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
  assert.equal(u.searchParams.get("response_type"), "id_token");
  assert.equal(u.searchParams.get("prompt"), "select_account");
  assert.equal(u.searchParams.get("hd"), "unprimdn.ac.id");
  assert.equal(u.searchParams.get("nonce"), "n1");
  assert.equal(u.searchParams.get("redirect_uri"), cfg.kembali);
});

test("bacaHasilMasuk", () => {
  assert.deepEqual(bacaHasilMasuk("#state=s1&id_token=aa.bb.cc", "s1"), { idt: "aa.bb.cc" });
  assert.equal(bacaHasilMasuk("#state=s2&id_token=aa.bb.cc", "s1"), null);
  assert.equal(bacaHasilMasuk("#state=s1&id_token=aa.bb.cc", undefined), null);
  assert.equal(bacaHasilMasuk("", "s1"), null);
  assert.deepEqual(bacaHasilMasuk("#state=s1&error=access_denied", "s1"), { galat: "access_denied" });
  assert.deepEqual(bacaHasilMasuk("#state=s1&id_token=<x>", "s1"), { galat: "token_tidak_sah" });
});

test("kunciSah dan urlPortal", () => {
  const k = "cmV6YUB1bnByaW1kbi5hYy5pZHwxNzk5.abcdefghijklmnopqrstuvwxyz0123456789ABCDEFG";
  assert.equal(kunciSah(k), true);
  assert.equal(kunciSah("x.y"), false);
  assert.equal(kunciSah(null), false);
  assert.equal(urlPortal("https://p/exec"), "https://p/exec?app=1");
  assert.equal(urlPortal("https://p/exec", { kunci: k }), "https://p/exec?app=1&k=" + k);
  assert.equal(urlPortal("https://p/exec", { kunci: "rusak" }), "https://p/exec?app=1");
  assert.equal(urlPortal("https://p/exec", { idt: "aa.bb.cc", nonce: "n1", kunci: k }), "https://p/exec?app=1&idt=aa.bb.cc&n=n1");
});

test("acak", () => {
  const a = acak(), b = acak();
  assert.match(a, /^[0-9a-f]{32}$/);
  assert.notEqual(a, b);
});
