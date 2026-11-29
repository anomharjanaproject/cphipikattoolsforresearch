# Survey Master by PUI-PT CPHI Universitas Udayana

Platform Survei Kepuasan Masyarakat (SKM) Layanan Kesehatan — versi 2.0 (workspace proyek)

Aplikasi web (PWA) untuk Survei Kepuasan Masyarakat di Puskesmas, klinik dan rumah sakit, sesuai **PermenPAN-RB No. 14 Tahun 2017**.
Frontend (HTML/CSS/JS) di-host di **GitHub Pages**; data disimpan di **Google Spreadsheet/Drive** melalui **Google Apps Script**.

## Yang baru di versi 2.0

| Fitur | Keterangan |
|---|---|
| **Beranda paket layanan** | Halaman depan menampilkan paket layanan (lihat tarif 2027 di atas). Setiap paket punya halaman detail: fitur, tabel batas paket, 3 use case, alur kerja, FAQ, tombol **Pesan paket** dan **Hubungi kami** (https://yayasan-pikat.org/) |
| **Workspace proyek (ala Trello/Asana)** | Setiap **Project Koordinator** membuat & mengelola proyeknya sendiri. Tampilan kartu atau **papan Kanban per tahap** (Persiapan → Pengumpulan → Analisis → Pelaporan → Selesai), seret-lepas di desktop |
| **Anggota & undangan** | Koordinator menambah anggota via email atau **tautan undangan** (bisa dikirim lewat WhatsApp). Pendaftar lewat undangan langsung aktif & masuk proyek. Peran per proyek: Koordinator Proyek, Data Manager, Enumerator, Pengamat — satu akun bisa berbeda peran di proyek berbeda |
| **Visibilitas proyek** | *Pengisian publik* dan *Dashboard publik* diatur terpisah per proyek. Proyek terbatas hanya bisa dibuka anggota |
| **Tugas tim** | Papan Kanban tugas (Belum/Sedang/Selesai) dengan PIC, tenggat, prioritas, target & capaian. Enumerator dapat memperbarui tugasnya sendiri |
| **Paket & kuota otomatis** | Jumlah proyek, fasilitas per proyek, batas respons, mode pengisian, impor data, dashboard publik dan masa berlaku dibatasi otomatis sesuai paket |
| **Skip logic lengkap** | Tampil bersyarat (DAN/ATAU, 13 operator), logika bagian, lompat per pilihan & Ya/Tidak, "lanjut ke" per bagian, **akhiri survei** (skrining), **filter opsi**, **piping** `{id}`, **kolom hitung** (rumus: `jika`, `minggu_antara`, `tahun_antara`, `tambah_hari`, dsb.), aturan validasi antarjawaban, variabel konteks (fasilitas, unit, mode, tanggal, hari, jam), **pemeriksa logika** di Form Builder |
| **Kop laporan per proyek** | Nama instansi & penandatangan laporan dapat diatur per proyek |
| **Super Admin** | Menyetujui akun Koordinator + menetapkan paket/kuota/masa berlaku, mengelola pesanan paket, melihat semua proyek |

## Yang baru di versi 2.2 — tarif 2027 & perbaikan

**Paket & tarif 2027** (sumber: *Price List SKM Puskesmas 2027* dan *Usulan Tarif Survei Kepuasan Rumah Sakit 2027*; harga belum termasuk pajak):

| Paket | Tarif |
|---|---|
| Uji Coba Gratis | Rp0 · 30 hari · maks. 50 respons |
| SKM Puskesmas · Laporan Inti | 100–200 sampel Rp3,5 jt · 201–300 Rp4,5 jt · 301–400 Rp6,5 jt · >400 Rp7 jt |
| SKM Puskesmas · Laporan Lengkap | 100–200 sampel Rp6 jt · 201–300 Rp7 jt · 301–400 Rp8 jt · >400 Rp10 jt |
| Add-on Puskesmas | SKM Luar Gedung (<200) Rp2,5 jt · SPZI (<100) Rp1 jt · SK Pegawai (<100) Rp1 jt |
| SKM Rumah Sakit (per periode) | ≤400 mulai Rp45 jt · 401–750 Rp45–55 jt · 751–1.000 Rp55–65 jt · 1.001–1.500 Rp65–80 jt · 1.501–2.000 Rp80–120 jt · >2.000 sesuai lingkup |
| Kustom / Dinas Kesehatan | sesuai lingkup |

- Setiap halaman paket memuat tabel tarif, cakupan laporan inti, ketentuan harga, dasar penetapan penawaran (RS), contoh penggunaan, dan **kalkulator perkiraan biaya** (dari jumlah sampel atau jumlah kunjungan → sampel Krejcie & Morgan, pilihan laporan & add-on). Perkiraan ikut terkirim bersama pesanan.
- Paket *Laporan Inti* otomatis hanya bisa membuat laporan ringkas di aplikasi; laporan lengkap tersedia pada paket *Laporan Lengkap*, Rumah Sakit, dan Kustom.
- Tarif mudah diubah di `js/paket-info.js` (tabel `TARIF`) dan batas fitur di `js/core.js` (`PAKET`). Paket lama (Mandiri, Enumerator, Wilayah) tetap dikenali untuk akun yang sudah memakainya, tetapi tidak lagi ditawarkan.

**Hubungi admin via WhatsApp** — semua tombol “Hubungi kami/admin” (beranda, detail paket, pesanan terkirim, pendaftaran terkirim, gagal masuk/lupa password, kuota proyek penuh, Profil, Bantuan) membuka WhatsApp ke **0895-1990-2112** dengan pesan otomatis sesuai konteks (nama, instansi, paket, perkiraan biaya). Nomor dapat diganti Super Admin di **Pengaturan → Nomor WhatsApp admin**.

**Perbaikan**
- Galat *“Cannot read properties of undefined (reading 'panjang')”*: muncul bila frontend sudah versi baru tetapi Apps Script belum diperbarui. Aplikasi kini tetap berjalan dan menampilkan peringatan “Server Apps Script belum diperbarui”.
- Pemuatan lebih cepat: beranda & halaman proyek tampil seketika dari data tersimpan di perangkat lalu diperbarui di latar; service worker memakai salinan cache bila jaringan > 4 detik.
- Perbaikan cache lokal (IndexedDB) yang sebelumnya bisa mengembalikan data kosong yang keliru.

## Yang baru di versi 2.1 — mudah dipakai siapa saja

| Fitur | Keterangan |
|---|---|
| **Tur & tips di semua halaman** | Saat halaman pertama kali dibuka, muncul tur bersorot langkah demi langkah dengan bahasa sederhana. Tombol **?** di kiri bawah memutarnya kembali. Profil → *Putar ulang semua tips* / matikan tips otomatis |
| **Beranda ramah** | “Halo, …! Mau mengerjakan apa hari ini?” dengan tombol besar *Lanjutkan proyek*, *Tugasku*, *Buat proyek baru*. Kartu proyek menampilkan “Langkah 2 dari 5 · Kumpulkan jawaban pasien” beserta jumlah jawaban dibanding target |
| **Panduan 5 langkah per proyek** | Siapkan → Kumpulkan → Periksa → Laporkan → Selesai. Kotak *Langkah yang sedang dikerjakan* selalu menunjukkan satu pekerjaan berikutnya + tombol **Kerjakan sekarang**. Daftar periksa tercentang otomatis dari data (tempat layanan, unit, kuesioner aktif, target sampel Krejcie & Morgan). Langkah berpindah otomatis, atau ditandai manual untuk Periksa/Laporkan |
| **Tur rinci tiap langkah** | Tombol *Lihat cara mengerjakan langkah ini* menyorot menu yang dipakai pada langkah tersebut; tur otomatis muncul saat pertama kali tiba di langkah baru |
| **Tampilan sesuai peran** | Enumerator langsung melihat “Isi survei bersama pasien”; Pengamat melihat “Lihat hasil survei” |
| **Menu berbahasa sederhana** | Menu dikelompokkan per langkah: Tempat & Unit, Kuesioner, Template SKM, Sebar QR & Link, Isi Survei, Data Jawaban, Hasil Survei, Laporan |

## Fitur inti (tetap)

Instrumen standar 9 unsur, form builder 23 tipe pertanyaan, mode enumerator **offline**, responden (tautan/QR/WhatsApp), kiosk, dashboard IKM dengan n dan %, dashboard publik + embed, laporan Bab I–V ringkas/**lengkap** (narasi analitis + literatur) dalam PDF/Word/Excel, impor data dari platform lain, spreadsheet respons per periode, perlindungan data pribadi (UU PDP).

## Struktur folder

```
index.html            aplikasi utama
embed.html            dashboard publik untuk iframe
manifest.json, sw.js  PWA & cache offline
css/app.css           gaya
icons/                logo
js/config.js          ← ISI API_URL
js/core.js            IKM, skip logic, validasi, paket (dipakai juga di Apps Script → Core.gs)
js/server.js          SELURUH aksi backend: akun, proyek, anggota, tugas, respons (→ Server.gs)
js/mock.js            penyimpanan localStorage untuk MODE DEMO (memakai server.js yang sama)
js/api.js             koneksi API, sesi, proyek aktif, antrean offline
js/workspace.js       beranda paket, workspace proyek, panduan 5 langkah, tugas, anggota, undangan
js/tour.js            tur & tips setiap halaman (isi tips mudah disunting)
js/paket-info.js      isi halaman paket (use case, FAQ) — mudah disunting
js/renderer.js        tampilan pengisian survei (mengikuti alur skip logic)
js/builder.js         form builder + editor logika
js/dashboard.js, report.js, narasi.js, admin.js, importer.js, app.js
apps-script/          Code.gs, Core.gs, Server.gs, appsscript.json → salin ke Google Apps Script
```

## Coba dulu (mode demo)

Biarkan `API_URL` kosong di `js/config.js`, lalu buka lewat server lokal (`python -m http.server`) atau GitHub Pages. Password semua akun demo: `demo1234`.

| Akun | Isi demo |
|---|---|
| `superadmin@demo.id` | semua proyek, 2 pendaftaran menunggu, 2 pesanan paket |
| `koordinator@demo.id` | paket Wilayah, 3 proyek: **SKM Puskesmas Kota Maju** (534 respons), **Survei Pengalaman Pasien KIA** (contoh skip logic kehamilan + kolom hitung usia kehamilan/HPL), **SKM RSUD 2027** (persiapan, terbatas) |
| `datamanager@demo.id` | Data Manager di 2 proyek |
| `enumerator@demo.id` | Enumerator di 2 proyek, punya tugas |
| `kadinkes@demo.id` | Pengamat (dashboard & laporan saja) |

Data demo tersimpan di browser; **Pengaturan → Reset data demo** mengembalikannya.

## Pemasangan produksi

### 1. Backend Google Apps Script (3 file)
1. https://script.google.com → **New project**.
2. **Code.gs** ← isi `apps-script/Code.gs`. Isi `ADMIN_EMAIL` dan `ADMIN_PASSWORD_AWAL` di bagian atas.
3. File baru **Core.gs** ← isi `apps-script/Core.gs` (= `js/core.js`).
4. File baru **Server.gs** ← isi `apps-script/Server.gs` (= `js/server.js`).
5. (Opsional) tampilkan & tempel `appsscript.json`.
6. Pilih fungsi **setup** → **Run** → izinkan akses. Membuat folder Drive, spreadsheet Master (termasuk sheet `projects`, `members`, `invites`, `tasks`, `orders`), dan akun **Super Admin**.
7. **Deploy → New deployment → Web app**: *Execute as: Me*, *Who has access: Anyone*. Salin URL `/exec`.

> **Memperbarui dari versi 1.x:** salin ketiga file, jalankan `setup()` sekali lagi (kolom baru ditambahkan otomatis, dan data lama dipindahkan ke proyek "Proyek Utama" milik Super Admin), lalu **Deploy → Manage deployments → Edit → New version**. Fungsi `migrasiKeProyek()` dapat dijalankan manual bila diperlukan.

Opsional: jalankan `siapkanDemoKotaMaju()` untuk membuat proyek contoh, lalu impor `Data_Dummy_SKM_Puskesmas_Kota_Maju_534.xlsx` dari menu Impor Data di proyek tersebut.

### 2. Frontend di GitHub Pages
1. Isi `API_URL` di `js/config.js`.
2. Unggah semua file ke repositori → **Settings → Pages → Deploy from branch**.

### 2b. (Alternatif) Hosting di Niagahoster / cPanel dengan domain sendiri
1. Isi `API_URL` di `js/config.js`.
2. Member Area Niagahoster → Hosting → **File Manager** → buka `public_html` (atau subfolder, mis. `public_html/skm`).
3. Unggah **isi** zip lalu **Extract** — pastikan `index.html` dan `.htaccess` berada langsung di folder tersebut (aktifkan *Show hidden files* untuk melihat `.htaccess`).
4. Aktifkan **SSL** gratis untuk domain, lalu buka `https://domainanda` (HTTPS wajib untuk mode offline).
5. `.htaccess` sudah memaksa HTTPS, mencegah file lama tercampur setelah update, dan menutup folder `apps-script`.
6. Setiap update: unggah & timpa file, lalu buka aplikasi dan muat ulang. Apps Script tidak perlu diubah karena domain baru.

### 3. Alur penggunaan
1. Calon koordinator memilih paket di beranda → **Daftar** (jenis akun *Project Koordinator*) atau **Pesan paket**.
2. Super Admin: **Akun Pengguna → Menunggu** → tetapkan paket, kuota & masa berlaku → **Setujui**. Pesanan masuk di **Pesanan Paket**.
3. Koordinator: **Proyek baru** → atur visibilitas & kop laporan → **Faskes & Unit** → **Periode** → **Form Builder** (instrumen standar / baru + logika) → status **Aktif**.
4. **Anggota**: buat tautan undangan per peran, kirim via WhatsApp. **Tugas Tim**: bagi target pengumpulan data.
5. Kumpulkan data (Isi Survei/QR/Kiosk) → validasi di **Data Respons** → **Dashboard** → **Laporan SKM** → publikasikan.

## Hak akses ringkas

| Aksi | Koordinator Proyek | Data Manager | Enumerator | Pengamat |
|---|---|---|---|---|
| Form, faskes, periode, anggota, visibilitas | ✔ | | | |
| Kelola tugas | ✔ | ✔ | tugas sendiri | |
| Data respons, validasi, impor | ✔ | ✔ | | |
| Dashboard & laporan | ✔ | ✔ | | ✔ |
| Mengisi survei (termasuk offline) | ✔ | ✔ | ✔ | |

## Kecepatan & keamanan

**Kecepatan**
- Mode produksi tidak memuat file demo (±90 KB lebih ringan); logo dikompres (±400 KB → ±70 KB). Pustaka berat (grafik, PDF, Word, Excel, QR) baru diunduh saat dibutuhkan, lalu disimpan cache PWA.
- Server menyimpan hasil hitung dashboard/IKM & jumlah respons di CacheService; cache otomatis diperbarui setiap ada data masuk/diubah/dihapus. Dashboard publik yang sering dibuka tidak membaca ulang spreadsheet.
- Pembacaan tabel diingat selama satu permintaan; respons dipecah per periode agar spreadsheet tetap ringan.
- Batas yang tidak bisa dihindari: setiap panggilan Apps Script butuh ±1–3 detik (lebih lama pada panggilan pertama setelah lama tidak dipakai). Pengisian survei tidak menunggu server karena form tersimpan di perangkat dan jawaban dikirim di latar belakang.

**Keamanan**
- Password di-hash (SHA-256 berulang + salt + kunci rahasia), 5× salah → terkunci 15 menit. Token sesi ditandatangani HMAC dan terikat pada password: **ganti/reset password langsung mengeluarkan semua perangkat lain**; menonaktifkan akun langsung memutus akses.
- Semua hak akses diperiksa di server per proyek & per peran (bukan hanya disembunyikan di tampilan).
- Content-Security-Policy membatasi skrip hanya dari situs sendiri dan jsDelivr; pustaka CDN dikunci versi + **Subresource Integrity** (ditolak bila file diubah pihak lain).
- Anti-spam: honeypot di formulir daftar/pesan, batas laju (daftar 30/jam, pesanan 20/jam, isi survei publik 120/menit per form, login 300/menit), maks. 3 data per kiriman publik dan ±3 MB per respons.
- Teks diamankan dari injeksi HTML & rumus spreadsheet; dashboard publik tanpa data pribadi & teks bebas.
- Spreadsheet/Drive tetap privat milik akun pemasang; hanya logo di folder "Publik" yang dibagikan.
- Saran operasional: gunakan akun Google khusus instansi dengan verifikasi 2 langkah untuk memasang Apps Script, jangan bagikan spreadsheet Master, dan jalankan Deploy versi baru setiap memperbarui kode.

## Tidak bisa masuk sebagai Super Admin?
1. Pastikan **Core.gs** dan **Server.gs** berisi versi terbaru.
2. Jalankan **cekAkun** dan lihat *Execution log*.
3. Jalankan **resetAdmin** untuk mengatur password ke `ADMIN_PASSWORD_AWAL`.
4. Setelah mengubah kode: **Deploy → Manage deployments → Edit → Version: New version**.

## Catatan teknis
- Logika backend ditulis sekali di `js/server.js`; mode demo dan Apps Script hanya berbeda adaptor penyimpanan, sehingga perilaku izin, kuota dan skip logic identik.
- Skip logic dievaluasi ulang di server: jawaban dari pertanyaan yang tersembunyi/terlewati dibuang, kolom hitung dihitung ulang, dan respons yang terhenti oleh "akhiri survei" disimpan berstatus `tidak_memenuhi` (tidak masuk perhitungan IKM).
- Lompatan hanya boleh maju sehingga alur tidak bisa berputar.
- Permintaan ke Apps Script memakai `Content-Type: text/plain` (tanpa preflight CORS). Sesi 14 hari untuk kerja offline; pengiriman ganda dicegah dengan `client_uuid`.
- Setelah memperbarui file, naikkan `VER` di `sw.js`.
