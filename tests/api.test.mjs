// Portal Program Kerja CEDC UNPRI, aplikasi mandiri. (c) 2026 CEDC UNPRI. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { badanPermintaan, uraiJawaban, galatKunci } from "../assets/js/utils/api.js";

test("badanPermintaan data dan masuk", () => {
  assert.deepEqual(JSON.parse(badanPermintaan({ m: "awal", k: "kunci" })), { m: "awal", a: null, k: "kunci" });
  assert.deepEqual(JSON.parse(badanPermintaan({ m: "pilotSaveRecord", a: { x: 1 }, k: "k" })), { m: "pilotSaveRecord", a: { x: 1 }, k: "k" });
  assert.deepEqual(JSON.parse(badanPermintaan({ m: "masuk", idt: "a.b.c", n: "nonce", k: "diabaikan" })), { m: "masuk", idt: "a.b.c", n: "nonce" });
  assert.throws(() => badanPermintaan({ m: "" }));
});
test("uraiJawaban", () => {
  assert.deepEqual(uraiJawaban('{"ok":true,"data":{"a":1}}'), { a: 1 });
  assert.equal(uraiJawaban('{"ok":true,"data":null}'), null);
  assert.throws(() => uraiJawaban('{"ok":false,"error":"KUNCI: habis"}'), /KUNCI: habis/);
  assert.throws(() => uraiJawaban('{"ok":false}'), /menolak/);
  assert.throws(() => uraiJawaban("<html>login</html>"), /tidak terbaca/);
  assert.throws(() => uraiJawaban("null"), /tidak terbaca/);
});
test("galatKunci", () => {
  assert.equal(galatKunci("KUNCI: Sesi berakhir"), true);
  assert.equal(galatKunci("Akses ditolak"), false);
  assert.equal(galatKunci(undefined), false);
});
