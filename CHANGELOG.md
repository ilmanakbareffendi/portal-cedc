# Changelog

Format mengikuti Keep a Changelog; versi mengikuti SemVer.

## [2.16.0] - 2026-12-21
### Changed
- **Multi-pilih pill isian tambahan**: Seluruh isian bertipe Pilihan di Pustaka Isian (`Bentuk tindak lanjut`, `Media publikasi`, `Sumber pembiayaan`, serta isian pilihan baru ke depan) kini mendukung pemilihan lebih dari satu opsi sekaligus, kecuali `Moda pelaksanaan` yang tetap 1 pilihan. Opsi eksklusif (`Belum dipublikasikan` dan `Mandiri/Tanpa biaya`) otomatis melepas opsi lain dan sebaliknya.
- **Auto-numbering pintar pada catatan**: `Poin kesepakatan utama` diubah menjadi kotak teks multi-baris, dan bersama `Kendala (opsional)` serta `Tindak lanjut (opsional)` kini memiliki penomoran otomatis (`Enter` membuat nomor berikutnya, `Shift+Enter` membuat baris lanjutan di poin yang sama, dan baris nomor kosong dibersihkan otomatis).
- **Tata letak PDF lebih rapi**: Pada tabel **1. Capaian Indikator Program** dan **3. Lampiran Daftar Peserta Eksternal**, kolom kiri yang berulang dari program/kegiatan yang sama kini dikosongkan dengan pengelompokan warna baris; pada **2. Daftar Kegiatan Terlaksana**, **Poin kesepakatan utama** dipisah ke blok sendiri dan seluruh poin bernomor dirender sejajar rapi (privasi PDF dan kelengkapan tabel Excel tetap utuh).

## [2.15.0] - 2026-12-21
### Added
- **Unggah banyak berkas sekaligus (Fase 1)**:
  - Tombol utama **+ Unggah berkas (bisa banyak)** di kartu bukti memungkinkan pemilihan hingga 10 berkas sekaligus dengan pengelompokan kategori otomatis (foto, notulen, dokumen) dalam satu alur unggah yang ringkas.
- **Pita status sinkronisasi (`#hpSyncBar`)**:
  - Pita status di bagian atas aplikasi menampilkan status proses sinkronisasi data dengan skema Biru-Teal yang jernih dan animasi masuk yang halus.
### Changed
- **Hirarki visual, AI Aurora, dan kontras Biru-Teal WCAG AA+ (Fase 2)**:
  - Menyatukan identitas visual **AI Aurora** (`--ai-bg`, `--ai-bd`, `--ai-tx`, `--ai-grad`) pada seluruh titik masuk dan elemen AI: tombol **Tanya CEDC** berlabel di HP (`.htny`) dan desktop (`.tanya-btn`), tombol **Isi cepat dengan AI** / **Bantu isi AI** / **Tanya AI** (`.hp-ai-pill`), **Buat draf dengan AI** (`.heks-ai-btn`), lencana **Rekomendasi AI** (`.hp-ai-tag`), dan banner panduan AI (`.hp-ai-banner`), sambil menjaga warna peringatan pada lencana draf cadangan serta mempertahankan warna 6 unit operasional + CEDC dan warna capaian.
  - Meningkatkan kontras Biru-Teal menjadi `#0369A1` (hover `#075985`, WCAG AA+) pada tombol **+ Unggah berkas (bisa banyak)** (`.hp-bukti-primary`) dan lencana persentase proses unggah (`.hp-bukti-pct`).
  - Mempertegas hirarki permukaan kartu putih, pemisah bagian formulir, dan tombol aksi utama agar tetap rapi dan bebas luapan horizontal di layar HP `390 px` maupun Web `1440 px`.
- **Kecepatan dan kehalusan antarmuka (Fase 2)**:
  - Kompresi thumbnail pratinjau foto diperhemat menjadi maks `180` px JPEG kualitas `0.60` (~5 sampai 8 KB per foto) agar unggah massal dan pemuatan galeri lebih ringan.
  - Auto-draf lokal pada **Lapor kegiatan** dan **Lengkapi laporan** menjaga debounce `250` ms tanpa membangun ulang tampilan saat mengetik.
  - Transisi dan interaksi kartu, lembar bawah, pita sinkronisasi, dan banner draf memakai akselerasi GPU `transform`/`opacity` dengan kurva `cubic-bezier(.32,.72,0,1)` serta mematuhi penuh preferensi `prefers-reduced-motion: reduce`.

## [2.14.0] - 2026-12-21
### Changed
- **AI Auto-Fill formulir konsisten di semua jalur AI (Aturan Global Terbatas A)** (selaras server `24.10.0`):
  - **Tanya CEDC** dan asisten suara kini selaras mengizinkan dikte/pengisian peserta eksternal (`nama`, `instansi`, `jabatan` tanpa nomor HP, email, atau tautan pribadi) serta menerima isian parsial dan variasi kata kunci mitra/instansi yang wajar.
  - Konteks kegiatan atau program yang sedang dibuka (`kegiatanRef`, `programId`) disuntik otomatis di semua jalur AI (suara melayang, suara chat, dan tanya ketik), serta tombol **Tanya CEDC** di bilah atas web tetap mempertahankan formulir `Lapor kegiatan` atau `Detail kegiatan` yang terbuka untuk digabungkan.
  - Satu pintu penggabungan in-place (`tnyTerapkanAtauBuka`): saat AI mengisi ulang formulir yang sedang dibuka, foto/bukti yang sudah diunggah dan isian manual PIC tetap terjaga tanpa menumpuk formulir baru dan tetap tanpa simpan otomatis.
- **Percepatan unggah foto & penulisan server (Aturan Global Terbatas C)**:
  - Pemuatan gambar memakai `URL.createObjectURL` dengan pembersihan memori otomatis, foto diperkecil hingga maksimal `1280` px JPEG (`0.74`, turun ke `0.62` bila di atas 280 KB) dengan thumbnail dibuat dari kanvas kecil, serta gambar pada `notulen`/`dokumen` ikut dikompres hingga `1600` px JPEG (`0.78`) sebelum cek batas 10 MB.
  - Didukung caching ID folder Google Drive dan fast append-only di server `24.10.0` tanpa mengubah skema data, kontrak dasbor, maupun privasi.
- **Indikator & animasi loading menyeluruh (Aturan Global Terbatas B)**:
  - Seluruh tombol aksi simpan, terbitkan, lapor, batalkan, setujui/tolak usulan, pustaka isian, ekspor PDF/Excel, dan jadwal program kini menampilkan spinner `.hp-spin` dan pesan status tunggu jelas serta selalu pulih kembali di `finally`.
  - Kartu unggah bukti menampilkan kotak status tahap proses (`Mengompres foto...`, `Mengunggah ke Google Drive...`, `Menghapus bukti...`) lengkap dengan bar progres animasi, mendukung `prefers-reduced-motion`, serta menjaga tata letak tetap rapi di HP `390 px` dan Web `1440 px`.

## [2.13.0] - 2026-12-21
### Added
- **Tempel daftar peserta bebas dari WhatsApp berbantuan AI (`uraiPesertaAi`)** (selaras server `24.9.0`):
  - Tombol **Tempel daftar** di **Lapor kegiatan** kini mendukung salin-tempel pesan WhatsApp bebas (termasuk salam, jam pesan, tanda kurung, atau kalimat alami seperti "Pak Budi dari PT Telkom, beliau HR Manager") lewat tombol **Rapikan & masukkan**.
  - Nomor HP, email, tautan, dan angka 8+ digit disaring otomatis sebelum dikirim ke AI; hasil langsung mengisi kartu peserta yang dapat diperiksa dan disunting PIC sebelum menekan **Simpan hasil** (otomatis jatuh ke pengurai lokal bila AI tidak tersedia atau luring).
### Changed
- **Pulihkan desain Elegan 2 (Quiet Velvet Dock) matte dengan gelombang gradien ungu dinamis**: kapsul gelap pekat solid (`#151022` ke `#1D1531`) dengan tombol **Selesai** putih tegas dan tombol bulat **Ketik** gelap bersih, sambil mempertahankan gelombang cahaya ungu 2 lapis yang mengalir halus mengikuti suara secara real-time.
- **Tukar tempat footer (Footer Swap) saat AI suara aktif**: saat kapsul AI aktif di layar formulir, tombol bawah (**Simpan hasil**, **Simpan laporan**, **Lapor kegiatan**) menghilang halus sehingga kapsul AI menempati slot footer dengan bersih tanpa bertumpuk.
### Fixed
- **Hilangkan animasi tekan tembus (ghost-press) saat menekan Selesai**: penangan ketukan kapsul ambient dipindah dari `pointerdown` ke `click` disertai animasi keluar halus (~240 md) sebelum tombol footer aktif kembali, sehingga tombol di bawahnya tidak lagi terlihat ikut tertekan.

## [2.12.2] - 2026-12-21
### Added
- **Pengisian penuh semua kolom Lapor kegiatan lewat AI (dikte & proaktif)** (selaras server `24.8.2`):
  - AI kini dapat langsung mengisi seluruh kolom pada **Lapor kegiatan**, termasuk daftar **Peserta eksternal** (nama, instansi, jabatan; nomor HP dan email tetap disaring otomatis), **Kendala (opsional)**, dan **Tindak lanjut (opsional)** selain status, tanggal, angka hasil, fakultas, dan isian tambahan, lengkap dengan sorotan **Rekomendasi AI** (tetap tanpa simpan otomatis).
  - Tombol tunggal AI yang bersih tanpa tombol Ketik terpisah di **Lapor kegiatan**, **Lengkapi laporan**, dan **Detail kegiatan** (semuanya memakai pop-up orb suara melayang yang sama, dengan opsi beralih ke ketik di dalam orb; dari **Detail kegiatan**, AI langsung membuka dan mengisi formulir **Lapor kegiatan** sambil menjaga sesi suara tetap aktif).
### Changed
- **Desain Elegan 2 (Quiet Velvet Glass Dock)**: kapsul kaca buram gelap ramping (`max 348 px`) dengan nuansa glass juga pada tombol **Selesai** dan tombol bulat **Ketik**, disertai gelombang cahaya gradien ungu yang mengalir dinamis di tepi bawah mengikuti suara secara real-time.
- **Navigasi kembali langsung ke halaman Program**: saat membuka **Lapor kegiatan** dari kegiatan terkait di dalam halaman **Program** (**Lengkapi laporan**), satu kali tutup/kembali/simpan langsung membawa pengguna kembali ke halaman **Program** tanpa melewati **Detail kegiatan** dua kali.
- **Animasi geser & turun kartu lembar bawah HP bergaya fluid iOS (`11_gerak.js`, `01_hp_dasar.css`)**: memakai kurva pegas `cubic-bezier(.32, .72, 0, 1)`, akselerasi GPU `translate3d`, transisi mulus saat jari dilepas tanpa patah, dan durasi tutup yang mengikuti kecepatan geser jari.

## [2.12.1] - 2026-12-21
### Added
- **Mode suara melayang (Ambient Voice Orb) & rekomendasi langsung di formulir** (selaras server `24.8.1`):
  - Tombol berlabel jelas tepat di formulir: **Isi cepat dengan AI** (+ **Ketik**) di **Lapor kegiatan**, **Bantu isi AI** (+ **Ketik**) di **Lengkapi laporan**, dan **Tanya AI** di **Detail kegiatan**.
  - Saat dipicu dari **Lapor kegiatan** atau **Lengkapi laporan**, muncul pop-up orb suara melayang bergaya asisten di bagian bawah layar tanpa membuka jendela chat dan tanpa transkrip teks; rekomendasi AI dari Gemini 4 Live (`Sulafat`) langsung terisi ke kolom formulir yang sedang terbuka dengan sorotan ungu tipis dan lencana **Rekomendasi AI** (tetap tanpa simpan otomatis).
  - Pita konteks **Sedang membantu** + tombol **Obrolan baru** serta bar chip pertanyaan cepat persisten di panel **Tanya CEDC** mode ketik.
### Fixed
- Layout layar tanggung (900 sampai 1179 px): panel kanan kini tampil melayang (overlay) sehingga tabel dan kartu **Laporan** di sisi kiri tidak lagi terjepit.
- Halaman penuh **Lengkapi laporan** di latar belakang tidak lagi kosong putih atau transparan saat panel **Tanya CEDC** dibuka di atasnya.
- Penulisan inline kode pada balasan chat **Tanya CEDC** tampil rapi tanpa tanda backtick mentah.

## [2.12.0] - 2026-12-21
### Added
- Tahap 6 AI dalam laporan (to-do 45, selaras server `24.8.0`):
  - **Tanya CEDC kontekstual**: tombol **Tanya CEDC** hadir di header **Lengkapi laporan**, chip contoh pertanyaan menyesuaikan layar aktif (`lapor`, `lengkapi`, `ekspor`, `program`, `det`, `laporan`), serta panggilan `botTanya` dan `botSuara` mengirim metadata konteks layar aman (`layar`, `unit`, `bulan`, `programId`, `programNama`, `kegiatanRef`, `kegiatanJudul`).
  - **Prefill Lapor kegiatan & Program baru dari AI**: `lapor_kegiatan` mengisi otomatis fakultas sasaran (9 kode resmi UNPRI), isian tambahan aktif non-privat dari pustaka, dan pengingat manual apabila pengguna menyebut peserta eksternal (`adaEksternal`). `field_id` tak dikenal atau privat dibuang dengan catatan ramah yang mengarahkan ke **Usulkan isian baru**. `siapkan_program` meneruskan jenis kegiatan bawaan (`activityType`).
  - **Ringkasan eksekutif PDF berbantuan AI**: panel/lembar **Unduh laporan bulanan** memuat blok putih **Ringkasan eksekutif PDF (opsional)** dengan tombol **Buat draf dengan AI**, area teks yang dapat disunting PIC (maks 1200 karakter, reset otomatis saat unit atau bulan berganti), badge status (AI atau otomatis cadangan), dan pengiriman `ringkasanEksekutif` khusus ke PDF.
### Security
- Tidak ada data pribadi atau privat yang dikirim ke Gemini (peserta eksternal, kendala, tindak lanjut, catatan bebas, tautan Drive, maupun isian pustaka privat). AI hanya membuka draf formulir dan tidak pernah menyimpan otomatis; ringkasan eksekutif hanya masuk ke PDF dan tidak masuk ke Excel `.xlsx`.

## [2.11.0] - 2026-12-20
### Added
- Tahap 5 Ekspor PDF dan Excel dari halaman Laporan (to-do 44, selaras server `24.7.0`):
  - Tombol **Unduh laporan** pada halaman **Laporan** (HP dan Web) untuk PIC unit, Admin CEDC, dan Analis.
  - Panel/lembar **Unduh laporan bulanan** menampilkan periode aktif, pilihan 6 unit operasional (ditambah **Semua unit (khusus Excel)** bagi Admin dan Analis; lencana baca-saja untuk PIC satu unit), kartu **Unduh PDF Laporan Bulanan** (per unit agar cepat, berisi capaian indikator beserta artinya, daftar kegiatan, maks 2 foto, tautan Drive, dan lampiran peserta eksternal), serta kartu **Unduh Excel Rekap (.xlsx)** (3 lembar: Ringkasan, Per Kegiatan, dan Per Indikator).
  - Kartu hasil unduhan menampilkan nama berkas, ringkasan angka (`Program`, `Indikator`, `Kegiatan`, `Peserta eksternal`), dan tautan **Buka salinan PDF di Drive** bila tersedia.
### Security
- Rekap Excel `.xlsx` bebas data pribadi (tanpa nama peserta, jabatan, kendala, tindak lanjut, tautan Drive, maupun isian tambahan privat). Ekspor PDF menolak pilihan **Semua unit** dan PIC terkunci pada unit sendiri.

## [2.10.0] - 2026-12-20
### Added
- Tahap 4 Bukti Google Drive, Aturan Bukti Wajib per 5 Jenis Kegiatan, dan Pengingat 3 Hari (to-do 43, selaras server `24.6.0`):
  - **Lapor kegiatan**: kartu **Bukti kegiatan** menampilkan daftar syarat bukti wajib sesuai jenis program (`acara`: min. 1 foto, `rapat`: min. 1 notulen, `kunjungan`: min. 1 foto dan 1 notulen, `layanan`: opsional, `dokumen`: min. 1 dokumen), tombol **+ Unggah foto** (diperkecil otomatis di peramban hingga 1600 px JPEG beserta thumbnail 240 px), **+ Unggah notulen**, dan **+ Unggah dokumen** (maksimal 10 MB), pratinjau/tautan berkas dengan tombol **Hapus**, serta penahan ramah bila mencoba menyimpan **Terlaksana** sebelum bukti wajib lengkap.
  - **Detail kegiatan**: galeri foto, daftar bukti, tombol **Buka folder Drive**, dan unggah/hapus langsung untuk PIC unit pemilik atau Admin CEDC.
  - **Perlu tindakan**: penanda **Pengingat 3 hari** untuk kegiatan program terbit yang melewati tanggal jadwal minimal 3 hari WIB dan belum dilaporkan.
### Security
- Bukti kegiatan dan tautan folder Google Drive hanya terlihat oleh PIC unit pemilik, Admin, dan Analis (Analis hanya baca tanpa tombol unggah atau hapus); unit lain tidak melihat bagian bukti maupun tautan Drive.

## [2.9.0] - 2026-12-20
### Added
- Tahap 3 Pustaka Isian Siap Pilih, Rekomendasi Bertingkat, Usulan Isian Baru, dan Isian Khusus per Program (to-do 42, selaras server `24.5.0`):
  - **Lapor kegiatan**: tombol **+ Tambah isian** membuka pemilih pustaka 3 tingkat rekomendasi (*Dipakai di program ini*, *Sering dipakai di kegiatan sejenis*, *Isian lain di pustaka*) dengan kotak cari seketika tanpa kehilangan fokus; tipe angka, pilihan, dan teks; isian khusus program muncul otomatis dengan label **Khusus program**, dan isian diarsipkan tetap tampil hanya baca bila sudah terisi di kegiatan lama.
  - **Usulkan isian baru**: formulir usulan di bagian bawah pemilih pustaka mengirim usulan PIC ke Admin CEDC untuk ditinjau terlebih dahulu (tidak langsung membuat kolom bebas).
  - **Program baru & Ubah program**: Admin CEDC dapat menetapkan daftar **Isian khusus program (opsional)**; PIC unit tetap melihat isian khusus tersebut secara hanya baca tanpa bisa mengubahnya.
  - **Kelola pustaka isian** (khusus Admin CEDC di halaman **Laporan**, termasuk saat membuka unit `CEDC`): tab **Usulan masuk** (sunting lalu **Setujui & masukkan ke pustaka** atau **Tolak** dengan catatan wajib) dan tab **Pustaka aktif** (tambah isian langsung, **Arsipkan**, atau **Aktifkan lagi**).
### Security
- Nilai isian tambahan bertanda privat (`is_private: true`) hanya tampil di **Detail kegiatan** untuk PIC unit pemilik, Admin, atau Analis.

## [2.8.0] - 2026-12-20
### Added
- Tahap 2 Lapor Kegiatan, Peserta Eksternal, Fakultas Sasaran, dan Indikator Unik Otomatis (to-do 41, selaras server `24.4.0`):
  - Lima jenis kegiatan utama program (`acara`, `kunjungan`, `rapat`, `layanan`, `dokumen`) di formulir **Program baru** dan **Ubah program & indikator**.
  - Isian **Lapor kegiatan** sesuai jenis program: pemilihan 9 fakultas sasaran resmi UNPRI, daftar peserta eksternal wajib (nama lengkap, instansi, jabatan opsional; tanpa nomor HP/email) untuk jenis kunjungan atau saat saklar peserta eksternal diaktifkan, tombol **+ Tambah peserta**, dan **Tempel daftar** untuk menempel daftar dari WhatsApp atau tabel.
  - Kolom opsional **Kendala** dan **Tindak lanjut** pada **Lapor kegiatan**, tampil di **Detail kegiatan** khusus untuk PIC unit pemilik, Admin, atau Analis.
  - Empat indikator unik (`IRU-P01-i2`, `IRU-P02-i2`, `LAU-P01-i2`, `CARU-P03-i2`) dihitung otomatis dari peserta eksternal atau fakultas sasaran kegiatan terlaksana dalam bulan aktual dan terkunci di **Lengkapi laporan** beserta rincian daftar instansi atau fakultas yang terhitung.
### Security
- Data privat peserta eksternal, kendala, dan tindak lanjut tidak tampil di detail kegiatan bagi unit lain dan tidak dikirim ke layanan AI atau dasbor BI.

## [2.7.2] - 2026-12-20
### Changed
- Lipatan **Sudah lewat** di **Agenda > Daftar** kini menampilkan semua kegiatan 30 hari terakhir mengikuti filter unit yang dipilih (**Semua unit** atau unit tertentu), dengan tombol **Lapor** tetap hanya muncul pada kegiatan milik unit aktif.

## [2.7.1] - 2026-12-20
### Added
- Tombol **Ubah indikator** di halaman **Lengkapi laporan** (di samping **Ubah jadwal** untuk PIC unit pemilik) untuk menambah, mengubah, atau menghapus indikator pada program yang sudah ada tanpa membuat program baru; ID indikator lama dipertahankan.
- Kotak **Satuan** pada editor indikator kini berupa dropdown daftar standar terkelompok (29 satuan) dengan tombol **+ Lainnya** terpisah yang selalu terlihat untuk mengetik satuan sendiri.
- Lipatan **Sudah lewat, belum dilaporkan (N)** di bagian atas **Agenda > Daftar** (rentang 30 hari sebelumnya) memakai tampilan baris Daftar lengkap dengan tombol **Lapor**; tetap tampil meski tidak ada kegiatan mendatang.
### Changed
- Label tab Agenda **Jadwal** diubah menjadi **Daftar** di HP dan web (nilai internal tetap sama agar tautan dan pengaturan tidak putus).
- Tombol **Lapor** kini tampil langsung di sisi kanan baris kegiatan pada **Agenda > Daftar** dan **Hari ini** (HP dan web), menggantikan lingkaran abu tanpa label; geser kanan untuk melapor tetap berjalan.
- Status kegiatan yang sudah lewat di **Detail kegiatan** menampilkan keterangan **Belum dilaporkan** (beserta jumlah hari keterlambatan).

## [2.7.0] - 2026-12-20
### Added
- Tahap 1 indikator mudah dipahami (to-do 40, selaras server `24.3.0`):
  - Lencana visual **Utama** pada indikator urutan pertama (tanpa mengubah bobot hitungan).
  - Arti 1 kalimat dan contoh konkret pada kartu indikator di **Lengkapi laporan**, **Program baru**, **Detail kegiatan** (daftar indikator program saat terhubung), dan **Lapor kegiatan** (di bawah indikator yang dijumlah dari laporan kegiatan).
  - Catatan aturan hitung unik untuk 4 indikator unik (fakultas/institusi/mitra yang sama dua kali dalam sebulan tetap dihitung satu).
  - Peringatan lunak saat jumlah indikator lebih dari 3 di **Program baru** (tombol **+ Tambah indikator** tetap aktif).
### Changed
- Empat istilah teknis sumber realisasi diganti label bahasa Indonesia sehari-hari: **Dihitung otomatis dari jumlah kegiatan**, **Dijumlah dari laporan kegiatan**, **Diisi sendiri tiap bulan**, dan **Tahapan pekerjaan**.
- Judul pilihan cara terisi di **Program baru** berubah menjadi **Bagaimana angka ini didapat?**, dan label definisi berubah menjadi **Arti indikator (1 kalimat sederhana)**.
- Indikator otomatis tetap terkunci di **Lengkapi laporan** dengan keterangan jelas asal angkanya dan jumlah kegiatan terlaksana bulan ini.

## [2.6.5] - 2026-12-19
### Changed
- Transisi dari tombol **Selesai** (dan tombol formulir saat sesi suara) ke formulir diberi jeda napas halus (~440 md) dengan animasi lembar meluncur masuk yang fluid (`cubic-bezier(.22,1,.36,1)`), tombol utama ikut muncul lembut, dan penahan klik tidak sengaja diperpanjang jadi 900 md setelah formulir terbuka.

## [2.6.4] - 2026-12-19
### Fixed
- Bug di HP saat menekan **Selesai** setelah bot menyiapkan formulir: jari yang baru terangkat dari tombol **Selesai** sempat memicu klik hantu (*phantom click*) ke tombol **Terbitkan / Simpan** yang posisinya sama di dasar layar, sehingga kegiatan langsung terbit tanpa konfirmasi PIC. Kini pembukaan formulir ditunda sejenak (80 md) dan klik ditahan 500 md (`hpNoClick`), sehingga PIC selalu memeriksa dan menekan tombol konfirmasi sendiri.

## [2.6.3] - 2026-12-19
### Changed
- Tanya CEDC: tombol suara dipindah ke sebelah kanan kolom ketik dengan lambang Gemini Live (gelombang + kilau).
- Tanya suara jauh lebih cepat tersambung: pra-muat token diam-diam saat panel dibuka, pra-koneksi ke Google, serta izin mikrofon, worklet audio, dan token berjalan paralel (butuh server 24.2.2).
- Konteks percakapan pada Tanya suara dikirim rapi lewat server (`botSuara`), bukan `clientContent` mentah saat tersambung, sehingga obrolan terasa lebih luwes dan konsisten.
### Fixed
- Bug sesi suara macet setelah membuka formulir dari tombol bot saat bot bicara lalu menyimpan atau kembali: tombol formulir menghentikan sesi suara secara bersih saat disentuh, gelembung transkrip diperbarui di tempat tanpa merusak tombol/gelombang, status `bicara`/`dengar` tidak lagi nyangkut, serta penjaga kesehatan sesi otomatis memulihkan audio atau menutup sesi bila mikrofon/WebSocket terputus.

## [2.6.2] - 2026-12-19
### Added
- Tombol **Ubah kegiatan** di detail kegiatan (di samping Batalkan kegiatan) untuk kegiatan yang sudah terbit dan belum terlaksana. Membuka formulir yang sama dengan yang disiapkan bot; judul, tanggal, jam, tempat, tamu, dan catatan bisa diubah, dan Master Agenda ikut diperbarui. Sebelumnya mengubah hanya bisa lewat Tanya CEDC.

## [2.6.1] - 2026-12-19
### Changed
- Tanya suara: formulir yang disiapkan bot tidak langsung terbuka dan sesi tidak langsung berakhir; formulir muncul sebagai tombol dan terbuka saat PIC menekan **Selesai** (masukan Ilman: jeda terlalu singkat).
- Tanya suara membawa percakapan sebelumnya (12 pesan terakhir) sebagai konteks.
- Setelah PIC menerbitkan, mengubah, membatalkan, atau melapor kegiatan, menyimpan program, atau laporan, percakapan Tanya CEDC mencatatnya (dengan kode kegiatan) agar bot ingat.

## [2.6.0] - 2026-12-18
### Added
- Tanya CEDC bisa menyiapkan perubahan kegiatan yang sudah ada (judul, tanggal, jam, tempat, unit tamu, catatan), pembatalan, lapor hasil kegiatan, dan isi laporan program bulanan, lewat ketik maupun suara. Bot hanya membuka formulir terisi; PIC menekan **Simpan perubahan**, **Ya, batalkan**, **Simpan hasil**, atau **Simpan laporan** sendiri (butuh server 24.1.0).
- Formulir Buat kegiatan punya mode ubah (judul "Ubah kegiatan", tombol **Simpan perubahan**); Master Agenda ikut diperbarui.

## [2.5.0] - 2026-12-17
### Added
- Unit CEDC (Kepala CEDC) untuk rapat koordinasi dan rapat mingguan; akun CEDC langsung membuka unit ini (butuh server 24.0.0).
- Tombol **Undang semua unit** di formulir Buat kegiatan (HP dan web).
### Changed
- Tampilan baca semua unit kini berlabel "Semua unit" (dulu "CEDC") agar tidak tertukar dengan unit CEDC.
- Saat masuk, aplikasi memakai unit pertama akun dari server kecuali PIC sudah memilih unit lain.

## [2.4.4] - 2026-12-17
### Fixed
- Formulir kegiatan dari Tanya CEDC memakai tanggal dari bot apa adanya, termasuk tanggal yang sudah lewat (sebelumnya diganti hari ini).

## [2.4.3] - 2026-12-17
### Fixed
- Tanya suara di HP: suara jawaban bot tidak terdengar. Suara diputar sebagai potongan AudioBuffer berurutan di AudioContext laju bawaan perangkat (bukan AudioContext 24 kHz + worklet); audio diganti baru bila tidak kunjung berjalan. Worklet kini hanya untuk merekam.
- Versi baru aplikasi terpakai tanpa pasang ulang: bila versi baru sudah terunduh, aplikasi dimuat ulang saat dibuka lagi dari latar belakang setelah minimal 30 detik (`perluMuatUlang`, diuji).
### Changed
- Gaya bicara bot suara lebih cepat, santai, dan bersemangat (instruksi server).

## [2.4.2] - 2026-12-17
### Fixed
- Tanya suara di HP Android: "Mendengarkan" tetapi suara tidak masuk (gelombang diam). Perekam disambung ke keluaran audio (syarat Chrome Android), audio dihidupkan ulang bila diam, lalu jalur cadangan dipakai otomatis; bila tetap diam, sesi berhenti dengan pesan dan keterangan teknis untuk diagnosis.

## [2.4.1] - 2026-12-17
### Fixed
- Agenda lewat suara: tanggal dan jam dari bot suara dibaca lebih longgar; bila bot memanggil formulir dengan rincian kurang, Google diberi tahu bagian yang kurang (bot bertanya lagi) dan PIC melihat pesannya. Aplikasi memberi tahu bila server belum versi terbaru (bot suara belum bisa mengisi formulir).

## [2.4.0] - 2026-12-17
### Added
- Tanya CEDC membantu membuat kegiatan dan program: bot bertanya aktif (tanggal, jam, bentrok, program yang cocok, tempat/Meet, unit tamu; untuk program: saran indikator beserta penjelasannya), lalu membuka formulir **Buat kegiatan** atau **Program baru** yang sudah terisi. Bot tidak menerbitkan atau menyimpan; PIC menekan Terbitkan/Simpan sendiri. Bekerja untuk tanya ketik dan suara (Gemini Live memanggil alat, sesi suara berakhir, formulir terbuka). Tombol "Buka formulir" tetap ada di percakapan. Butuh server versi 23 (metode `botTanya` mengembalikan `jenis` dan `draf`).

## [2.3.1] - 2026-12-17
### Fixed
- Tanya suara di HP (PWA terpasang) macet di "Menyambung" bila izin mikrofon tidak muncul: kini ada status per tahap (Meminta izin mikrofon, Menyiapkan, Menyambung), batas waktu tiap tahap, dan pesan langkah mengizinkan mikrofon yang menyesuaikan Android atau iPhone/iPad. Izin yang sudah ditolak langsung dikenali.
- Mikrofon direkam pada laju asli perangkat lalu diturunkan ke 16 kHz di AudioWorklet (HP tidak bisa dipaksa 16 kHz). AudioContext dihidupkan di dalam ketukan.
- Tombol Selesai bereaksi saat disentuh, termasuk ketika sesi masih menunggu izin.
### Changed
- Gelombang suara hanya bergerak bila ada suara (mikrofon saat mendengarkan, suara bot saat menjawab).

## [2.3.0] - 2026-12-16
### Added
- Tanya CEDC suara: tombol mikrofon di panel Tanya CEDC. Server memberi token sementara sekali pakai (metode API `botSuara`, Gemini 4 Live); suara dikirim langsung ke Google lewat WebSocket, jawaban diputar dan transkrip dua arah tampil di panel. Sesi maks 5 menit, 3 sesi per akun per hari; berhenti saat panel ditutup atau aplikasi disembunyikan.
- `assets/app/suara-worklet.js` (AudioWorklet rekam 16 kHz dan putar 24 kHz). CSP `connect-src` + `wss://generativelanguage.googleapis.com`.

## [2.2.0] - 2026-12-14
### Added
- Tanya CEDC: bot bantuan yang menjawab cara pakai aplikasi dan pertanyaan tentang kegiatan, program, dan laporan (Gemini 3.5 Flash Lite lewat server, cadangan 3.1 Flash Lite, lalu potongan panduan tanpa AI). HP: ikon bintang di bilah atas, lembar dari bawah. Web: tombol "Tanya CEDC" di bilah atas menggantikan ikon Bantuan, panel kanan. Hasil kotak cari kosong menawarkan "Tanyakan ke Tanya CEDC".
- Jawaban bot di-escape lalu hanya tebal dan butir yang diformat; percakapan hanya di memori halaman. Kunci Gemini hanya di server.

## [2.1.0] - 2026-12-13
### Added
- Jadwal bulan aktif per program: Setiap bulan, Bulan tertentu, atau Sesuai kegiatan (bawaan). Program hanya tampil di Laporan, Perlu tindakan, dan hitungan "n dari m" pada bulan aktifnya: jadwal cocok, ada kegiatan terhubung, diaktifkan manual, laporan sudah tersimpan, atau bulan program dibuat. Tenggat tetap tanggal 5 bulan berikutnya.
- Daftar lipat "program tidak dijadwalkan" di Laporan dengan tombol "Aktifkan bulan ini"; lembar laporan program menampilkan jadwal, alasan tampil, "Ubah jadwal", dan "Batalkan aktif bulan ini".
- Program baru: pilihan jadwal dan saran program mirip yang sudah ada ("Pakai program ini").
### Changed
- Teks pemberitahuan luring disesuaikan dengan data lokal v2 (data terakhir tetap bisa dilihat).

## [2.0.1] - 2026-12-13
### Fixed
- Kartu "Masuk dengan Google" tidak bisa ditekan: kartu tidak diposisikan di tengah dan tertutup lapisan pembuka serta bilah atas portal. Kini di tengah dan di atas semuanya (z-index pembuka 100).
- Jaring pengaman 15 detik (`penyelamat.js`) menimpa kartu masuk dengan kartu "Portal belum bisa dibuka"; kini tidak aktif bila layar pembuka sudah menampilkan kartu.

## [2.0.0] - 2026-12-13
### Changed
- Aplikasi mandiri tanpa iframe: UI portal dilayani langsung dari GitHub Pages dan mengambil data lewat API JSON Apps Script (fetch POST text/plain, identitas dari kunci sesi Masuk dengan Google). Mengatasi macet saat dipasang di Chrome, muat awal lambat, dan cookie pihak ketiga.
- Data terakhir disimpan di perangkat (per akun, maks 14 hari): aplikasi tampil seketika, lalu diperbarui sekali dari server; simpan ditahan sampai data segar tiba.
- Satu panggilan "awal" (sesi + catatan + laporan) menggantikan tiga panggilan.
- CSP: `connect-src` ke script.google.com dan `style-src-attr 'unsafe-inline'` (atribut style dinamis UI portal); tanpa skrip atau gaya sebaris.
### Added
- `utils/api.js`, `utils/cache.js`, `components/api.js` (tiruan google.script.run), `components/mulai.js`; tes api dan cache.
### Removed
- `components/bingkai.js` (iframe), `assets/css/base.css`.

## [1.3.1] - 2026-12-08
### Fixed
- Aplikasi bisa macet di layar pembuka di Chrome: service worker kini mengambil kerangka langsung dari server (`cache: reload` saat pasang, `no-cache` saat memperbarui), sehingga berkas lama dan baru tidak tercampur. VERSI v1.3.1.
- Jaring pengaman: bila modul utama gagal dimulai, kartu "Buka portal / Coba lagi" tampil (paling lambat 15 detik, `assets/js/penyelamat.js`), tidak lagi layar tertutup tanpa tombol.

## [1.3.0] - 2026-12-08
### Changed
- Layar pembuka baru (mockup disetujui Ilman): A kilau tenang (ikon, bintang ungu berkelip) sekejap, lalu B kerangka Hari ini dengan kilap sampai portal siap; teks status berganti menurut lama menunggu (`teksTunggu`). CSS di `assets/css/pembuka.css`. VERSI v1.3.0.

## [1.2.0] - 2026-12-08
### Added
- Masuk dengan Google di aplikasi (`components/masuk.js`, `utils/masuk.js`): pemilih akun Google untuk akun @unprimdn.ac.id, ID token diperiksa portal (v15), kunci sesi 30 hari. Aktif setelah `MASUK.clientId` di config.js diisi. Pesan baru dari portal: kunci, lupa, masuk, keluar.
### Changed
- Ikon baru: halaman kalender bergaya flat (bingkai Purple System, sudut terlipat), tulisan CEDC, kilau bintang ungu. Dipakai untuk ikon pasang, pintasan, favicon, dan layar pembuka.
- Service worker cache dulu lalu perbarui di belakang: layar pembuka tampil seketika walau sinyal lemah (VERSI v1.2.0).
- Preconnect ke script.google.com.

## [1.1.0] - 2026-12-08
### Fixed
- Setelah Keluar atau ganti akun dari portal (pesan "akun"), portal dimuat ulang saat aplikasi aktif lagi, sehingga tidak tertinggal di akun lama. Perlu portal versi 15.

## [1.0.0] - 2026-12-07
### Added
- Pembungkus aplikasi (PWA) untuk Portal Program Kerja CEDC UNPRI: manifest, service worker, ikon, gambar Open Graph.
- Layar pembuka bergaya varian C dan portal Apps Script di dalam iframe, dengan sinyal "siap" dari portal.
- Jalan cadangan "Buka portal" di jendela penuh bila portal tidak tampil dalam 12 detik (belum login, cookie diblokir).
- Banner "Pasang Portal CEDC" (dialog pasang bawaan Chrome/Edge), petunjuk Bagikan lalu Tambahkan ke Layar Utama di iPhone/iPad, dan petunjuk membuka di browser untuk WhatsApp.
- Pemberitahuan luring dan muat ulang otomatis saat koneksi kembali.
