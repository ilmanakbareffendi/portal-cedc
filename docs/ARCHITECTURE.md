# Arsitektur (v2.0.0, aplikasi mandiri)

```
GitHub Pages (repo ini, publik)                 Google (akun pusatkarir)
index.html + assets/app (UI portal) ─ fetch POST text/plain ─▶ script.google.com/macros/s/.../exec  (deployment API, Execute as Me, Anyone)
  manifest, sw.js, ikon                              └─ Api.gs doPost → CEDC_PORTAL (hak per unit dari UNIT_ACCESS) → Sheets + Master Agenda
accounts.google.com ◀─ pilih akun (ID token di #fragmen) ─ aplikasi ─ {m:"masuk", idt, n} ─▶ server periksa ke tokeninfo → kunci sesi 30 hari
```
- Tanpa iframe: tidak ada pemuatan bertingkat, tidak ada macet saat dipasang, tidak ada masalah cookie pihak ketiga.
- Identitas HANYA dari kunci sesi (HMAC, dibuat server setelah ID token Google diperiksa: aud, iss, hd, nonce, exp). Tanpa kunci sah semua metode data ditolak ("KUNCI: ..."). Hak per unit tetap dicek server (UNIT_ACCESS).
- POST bertipe text/plain berisi JSON {m, a, k} agar tidak ada preflight CORS (Apps Script tidak menjawab OPTIONS). Jawaban {ok, data|error}.
- UI portal = kode yang sama dengan versi Apps Script lama (server/sumber/portal-ui). Di sini `window.google.script.run` ditiru (components/api.js) sehingga semua panggilan server lewat satu pintu.
- `window.PORTAL_BOOT` (components/mulai.js) memberi UI: kunci, data terakhir dari perangkat, `segar()` (satu panggilan "awal": sesi + catatan + laporan), `simpan()`, `pesan()` (siap, masuk, keluar, habis).
- Data terakhir (localStorage `portal-cedc:data`, per akun, maks 14 hari) membuat aplikasi tampil seketika; sementara itu data segar diambil. Selama data masih "basi", simpan ditahan agar revisi tidak bentrok. Dihapus saat Keluar atau kunci berakhir.
- Kunci sesi di localStorage (`portal-cedc:sesi`): pengecualian standar CEDC; kunci bukan token Google, hanya bukti akun pilihan untuk portal, berlaku 30 hari. Membatalkan semua kunci: hapus Script Property `PORTAL_RAHASIA`.
- Service worker menyimpan berkas aplikasi saja (cache dulu, perbarui di belakang). Data tidak lewat service worker.
- Portal lama (iframe v1.3.1 dan web app Apps Script domain UNPRI) tetap ada sebagai jalan darurat ("Portal versi lama" di kartu galat).
