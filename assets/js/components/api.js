// Portal Program Kerja CEDC UNPRI, aplikasi mandiri. (c) 2026 CEDC UNPRI. All rights reserved.
// Satu-satunya pintu ke server: fetch POST text/plain ke API Apps Script, dan tiruan google.script.run
// agar kode UI portal (yang sama dengan versi Apps Script) berjalan tanpa diubah.
import { API_URL, BATAS_API_MS } from "../config.js";
import { badanPermintaan, uraiJawaban } from "../utils/api.js";

export async function panggilApi(req) {
  if (!API_URL) throw new Error("Alamat server belum diatur (config.js).");
  const kendali = new AbortController();
  const waktu = setTimeout(() => kendali.abort(), BATAS_API_MS);
  let res;
  try {
    res = await fetch(API_URL, {
      method: "POST", headers: { "Content-Type": "text/plain;charset=utf-8" }, body: badanPermintaan(req),
      signal: kendali.signal, credentials: "omit", redirect: "follow", cache: "no-store"
    });
  } catch {
    throw new Error(kendali.signal.aborted ? "Server terlalu lama menjawab. Coba lagi." : "Tidak ada koneksi ke server. Periksa internet Anda.");
  } finally { clearTimeout(waktu); }
  if (!res.ok) throw new Error("Server menjawab " + res.status + ". Coba lagi.");
  return uraiJawaban(await res.text());
}

/** window.google.script.run tiruan: run.withSuccessHandler(ok).withFailureHandler(gagal).metode(argumen, kunci). */
export function pasangTiruanGoogle() {
  const buat = (ok, gagal) => new Proxy({}, {
    get: (_, nama) => {
      if (nama === "withSuccessHandler") return (f) => buat(f, gagal);
      if (nama === "withFailureHandler") return (f) => buat(ok, f);
      if (typeof nama !== "string") return undefined;
      return (a, k) => { panggilApi({ m: nama, a, k }).then(ok || (() => {}), gagal || (() => {})); };
    }
  });
  window.google = { script: { run: buat(null, null) } };
}
