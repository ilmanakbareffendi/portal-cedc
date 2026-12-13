// Portal Program Kerja CEDC UNPRI, aplikasi mandiri. (c) 2026 CEDC UNPRI. All rights reserved.
import test from "node:test";
import assert from "node:assert/strict";
import { emailDariKunci, awalSah, bungkus, bacaCache } from "../assets/js/utils/cache.js";

const b64 = (s) => Buffer.from(s).toString("base64url");
const awal = { session: { email: "a@unprimdn.ac.id", units: ["IRU"] }, records: [], reports: [] };
const NOW = Date.UTC(2026, 11, 13);

test("emailDariKunci", () => {
  assert.equal(emailDariKunci(b64("Reza@unprimdn.ac.id|123") + ".tandatangan"), "reza@unprimdn.ac.id");
  assert.equal(emailDariKunci("rusak"), "");
  assert.equal(emailDariKunci(""), "");
  assert.equal(emailDariKunci(undefined), "");
  assert.equal(emailDariKunci(b64("bukan email|1") + ".x"), "");
});
test("awalSah", () => {
  assert.equal(awalSah(awal), true);
  assert.equal(awalSah({ ...awal, records: null }), false);
  assert.equal(awalSah({ ...awal, session: { units: "IRU" } }), false);
  assert.equal(awalSah(null), false);
});
test("bacaCache: milik akun, masih baru, bentuk sah", () => {
  const t = bungkus("a@unprimdn.ac.id", awal, NOW);
  assert.equal(bacaCache(t, "a@unprimdn.ac.id", NOW + 1000).ok, true);
  assert.equal(bacaCache(t, "b@unprimdn.ac.id", NOW + 1000), null, "akun lain");
  assert.equal(bacaCache(t, "a@unprimdn.ac.id", NOW + 15 * 86400000), null, "lewat 14 hari");
  assert.equal(bacaCache(t, "a@unprimdn.ac.id", NOW - 3 * 86400000), null, "cap waktu dari masa depan");
  assert.equal(bacaCache("{rusak", "a@unprimdn.ac.id", NOW), null);
  assert.equal(bacaCache(null, "a@unprimdn.ac.id", NOW), null);
  assert.equal(bacaCache(bungkus("a@unprimdn.ac.id", { session: {} }, NOW), "a@unprimdn.ac.id", NOW), null);
  assert.equal(bacaCache(t, "", NOW), null);
});
