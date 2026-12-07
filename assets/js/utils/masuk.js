// Portal Program Kerja CEDC UNPRI, pembungkus aplikasi. (c) 2026 CEDC UNPRI. All rights reserved.
// Fungsi murni untuk "Masuk dengan Google" (pilih akun di aplikasi). Diuji di tests/masuk.test.mjs.
// Alur: pemilih akun Google (OpenID Connect, response_type=id_token) → kembali ke aplikasi dengan ID token di #fragmen
// → portal memeriksa token ke Google dan memberi kunci sesi → kunci dipakai pada pembukaan berikutnya.

/** URL pemilih akun Google untuk akun domain UNPRI. */
export function buatUrlMasuk(cfg, nonce, state) {
  const q = new URLSearchParams({
    client_id: cfg.clientId, redirect_uri: cfg.kembali, response_type: "id_token",
    scope: "openid email", nonce, state, prompt: "select_account", hd: cfg.domain
  });
  return "https://accounts.google.com/o/oauth2/v2/auth?" + q.toString();
}

/** Baca #fragmen jawaban Google. Hasil {idt} bila sah dan state cocok, {galat} bila Google menolak, null bila bukan jawaban masuk. */
export function bacaHasilMasuk(hash, stateHarap) {
  const p = new URLSearchParams(String(hash || "").replace(/^#/, ""));
  if (!p.has("state") || !stateHarap || p.get("state") !== stateHarap) return null;
  if (p.get("error")) return { galat: p.get("error") };
  const idt = p.get("id_token") || "";
  return /^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(idt) ? { idt } : { galat: "token_tidak_sah" };
}

/** Kunci sesi dari portal: dua bagian base64url dipisah titik. */
export function kunciSah(k) {
  return typeof k === "string" && /^[A-Za-z0-9_-]{8,400}\.[A-Za-z0-9_-]{20,100}$/.test(k);
}

/** URL portal di dalam bingkai: app=1, ditambah ID token (sekali) atau kunci sesi. */
export function urlPortal(dasar, { idt, nonce, kunci } = {}) {
  const q = new URLSearchParams({ app: "1" });
  if (idt) { q.set("idt", idt); q.set("n", nonce || ""); }
  else if (kunciSah(kunci)) q.set("k", kunci);
  return dasar + "?" + q.toString();
}

/** Nilai acak untuk nonce dan state. */
export function acak(rng = crypto) {
  const b = new Uint8Array(16); rng.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
}
