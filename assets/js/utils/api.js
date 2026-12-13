// Portal Program Kerja CEDC UNPRI, aplikasi mandiri. (c) 2026 CEDC UNPRI. All rights reserved.
// Fungsi murni untuk bicara dengan API Apps Script (server/sumber/t2/Api.gs). Diuji di tests/api.test.mjs.
// Permintaan dikirim sebagai text/plain berisi JSON agar browser tidak mengirim preflight CORS (Apps Script tidak menjawabnya).

/** Isi POST: {m, a, k} untuk metode data, atau {m:"masuk", idt, n} untuk menukar ID token Google dengan kunci sesi. */
export function badanPermintaan({ m, a, k, idt, n }) {
  if (typeof m !== "string" || !m) throw new Error("Metode kosong.");
  if (m === "masuk") return JSON.stringify({ m, idt, n });
  return JSON.stringify({ m, a: a === undefined ? null : a, k: k || "" });
}

/** Membaca jawaban API. Mengembalikan data, atau melempar Error berisi pesan server. */
export function uraiJawaban(teks) {
  let j;
  try { j = JSON.parse(teks); } catch { throw new Error("Jawaban server tidak terbaca. Coba lagi."); }
  if (!j || typeof j !== "object") throw new Error("Jawaban server tidak terbaca. Coba lagi.");
  if (j.ok === true) return j.data;
  throw new Error(typeof j.error === "string" && j.error ? j.error : "Server menolak permintaan.");
}

/** true bila galat berarti kunci sesi hilang atau berakhir (server memberi awalan "KUNCI:"). */
export function galatKunci(pesan) {
  return String(pesan || "").indexOf("KUNCI:") === 0;
}
