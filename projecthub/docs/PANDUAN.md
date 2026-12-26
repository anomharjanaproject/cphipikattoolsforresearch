# ProjectHub — Panduan Lengkap

> Untuk cara upload ke GitHub & push ke Apps Script, lihat [README](../README.md).

Workspace manajemen proyek untuk konsultan & dosen.
Komponennya: **GitHub Pages** (tampilan), **Google Apps Script** (API + email), dan **Google Sheets** (database).

```
index.html (GitHub Pages) ──fetch──▶ Code.gs (Apps Script Web App) ──▶ Google Sheets
                                              └──▶ MailApp (notifikasi & pengingat)
```

## 1. Siapkan Spreadsheet & Apps Script

1. Buat Google Spreadsheet baru dengan akun Workspace Anda, misalnya beri nama **ProjectHub DB**.
2. Buka menu **Extensions ▸ Apps Script**.
3. Hapus isi `Code.gs` bawaan, lalu tempel seluruh isi file `Code.gs`.
4. *(Opsional)* Klik ikon roda gigi ⚙️ **Project Settings** di bilah ikon paling kiri, centang **Show "appsscript.json" manifest file in editor**, lalu ganti isinya dengan file `appsscript.json`. Langkah ini boleh dilewati.
5. Di bagian atas `Code.gs`, ubah `CONFIG.APP_URL` ke alamat GitHub Pages Anda (lihat langkah 3). Opsi lain yang bisa diatur:
   - `ALLOWED_DOMAINS`: batasi pendaftaran, misalnya `['firma.co.id', 'kampus.ac.id']`. Biarkan kosong agar semua email bisa mendaftar.
   - `AUTO_APPROVE`: isi `true` jika pendaftar langsung aktif tanpa persetujuan admin (tidak disarankan).
6. Pilih fungsi **setup** di toolbar, lalu klik **Run**. Setujui izin yang diminta (Sheets, Mail, Triggers). Proses ini akan:
   - membuat sheet `Users`, `Projects`, `Milestones`, `Deliverables`, `Tasks`, `ActivityLog`;
   - memasang trigger pengingat harian (07.00 WITA) dan ringkasan mingguan (Senin 07.00).

## 2. Deploy sebagai Web App

1. Klik **Deploy ▸ New deployment ▸ Select type: Web app**.
2. Isi pengaturan berikut:
   - **Execute as:** Me
   - **Who has access:** **Anyone**
3. Klik **Deploy**, lalu salin **Web app URL** (berakhiran `/exec`).

> ⚠️ **Khusus Google Workspace:** jika opsi **Anyone** tidak muncul (hanya ada "Anyone within [domain]"), berarti admin Workspace membatasi berbagi ke luar domain. Minta admin mengizinkannya di *Admin console ▸ Apps ▸ Google Workspace ▸ Drive and Docs ▸ Sharing settings*.
>
> Akses "Anyone" tetap aman. Semua data dilindungi oleh login dan pengecekan role di server; tanpa token yang valid, API tidak mengembalikan data apa pun.

**Saat mengubah Code.gs di kemudian hari:** gunakan **Deploy ▸ Manage deployments ▸ ✏️ Edit ▸ Version: New version**. Dengan cara ini URL tetap sama. Jangan membuat deployment baru, karena URL-nya akan berubah.

## 3. Publikasikan di GitHub Pages

1. Buat repository baru, misalnya `projecthub`. Repository **boleh publik**, karena tidak ada data di dalam file HTML.
2. Buka `index.html`, lalu tempel Web app URL ke baris:
   ```js
   const API_URL = 'https://script.google.com/macros/s/XXXX/exec';
   ```
3. Upload `index.html` ke repository.
4. Buka **Settings ▸ Pages ▸ Source: Deploy from a branch ▸ main / (root) ▸ Save**.
5. Setelah 1–2 menit, aplikasi tersedia di `https://USERNAME.github.io/projecthub/`. Pastikan alamat ini sama dengan `CONFIG.APP_URL` di Code.gs.

> Tips: jika `API_URL` dibiarkan kosong, aplikasi berjalan dalam **mode demo** dengan data contoh. Mode ini berguna untuk mencoba tampilan sebelum backend siap.

## 4. Registrasi & onboarding

**Akun pertama (Anda sebagai Super Admin)**
1. Buka alamat aplikasi. Karena belum ada akun, halaman **Daftar** langsung muncul.
2. Isi nama, email, dan password. **Gunakan email pemilik script** (akun Google yang menjalankan `setup`). Akun pertama hanya bisa didaftarkan dengan email ini, supaya tidak ada orang lain yang mengambil alih peran Super Admin.
3. Masukkan kode 6 digit yang dikirim ke email Anda. Anda langsung masuk sebagai **Super Admin**, dan layar sambutan akan memandu langkah awal.

**Anggota tim**, ada dua cara:
- **Mendaftar sendiri.** Bagikan alamat aplikasi, lalu anggota mengisi **Daftar** dan memverifikasi emailnya. Anda menerima email "Pendaftar baru", lalu buka **Tim & Akses ▸ Menunggu persetujuan**. Pilih **Setujui** dan tentukan jenis akunnya, atau **Tolak**. Role di proyek diatur di masing-masing proyek. Pendaftar akan menerima email saat akunnya aktif.
- **Ditambahkan oleh Super Admin / Admin Organisasi.** Buka **Tim & Akses ▸ + Akun**. Anggota menerima email berisi password sementara dan wajib menggantinya saat login pertama.

**Lupa password:** di halaman Masuk, klik **Lupa password?**. Kode dikirim ke email, lalu pengguna membuat password baru dan langsung masuk.

## 5. Mulai menggunakan

1. Setiap pengguna melihat layar sambutan sesuai role-nya saat pertama kali masuk.
2. Tambahkan atau setujui akun di menu **Tim & Akses**, atau undang orang langsung dari proyeknya.
3. Di **Mode Tim**, buat proyek, tentukan Team Lead dan anggota, lalu tambahkan milestone (dengan bobot %), deliverable, dan tugas.
4. Di **Mode Personal**, catat mata kuliah, riset, publikasi, atau pengabdian yang Anda kerjakan sendiri. Ruang ini tertutup, kecuali proyeknya diberi afiliasi CPHI/PIKAT.

## Sinkronisasi antar perangkat & tab

- Setiap perubahan di server menaikkan **nomor versi data**. Semua tab dan perangkat yang terbuka mengecek nomor ini tiap **15 detik**, lalu memuat ulang data hanya jika ada perubahan.
- **Tab lain di browser yang sama** langsung diperbarui begitu Anda menyimpan.
- Pengecekan berhenti saat tab tidak aktif, dan langsung dijalankan lagi saat aplikasi dibuka kembali di HP.
- Data terakhir disimpan di perangkat, sehingga aplikasi **tampil seketika** saat dibuka, lalu diperbarui di latar belakang.
- Jika Anda sedang mengisi form, sinkronisasi ditunda sampai form ditutup, jadi isian tidak hilang.
- **Edit manual langsung di Google Sheets** juga ikut tersinkron melalui trigger `onSheetEdit`.
- Interval pengecekan bisa diubah lewat `SYNC_SECONDS` di `index.html`.

> Setelah memperbarui `Code.gs` versi ini, **jalankan `installTriggers()` sekali** dari editor untuk memasang trigger `onSheetEdit`.

## Mode Tim vs Personal & pencegahan salah klik

- **Penanda mode selalu terlihat.** Lencana di topbar bertuliskan *Mode Tim · dikerjakan bersama* (ungu) atau *Mode Personal · dikerjakan sendiri* (hijau toska), dan garis bawah topbar berwarna sama.
- **Jenis proyek dipilih secara sadar.** Form *Proyek baru* diawali dua kartu pilihan, **Proyek Tim** atau **Proyek Personal**, dan tombol simpannya ikut berubah: "Buat proyek tim" / "Buat proyek personal".
- **Ubah jenis proyek kapan saja** lewat **Edit ▸ Jenis proyek**:
  - *Personal → Tim*: dilakukan oleh pemilik. Pilih susunan tim; Anda otomatis menjadi Team Lead, dan anggota menerima email.
  - *Tim → Personal*: dilakukan oleh Team Lead. Anggota lain kehilangan akses ke ruang kerjanya dan menerima email. Data tidak dihapus. Proyek berafiliasi tetap terlihat di Monitoring.
  - Sebelum disimpan, muncul konfirmasi yang menjelaskan dampaknya, termasuk siapa saja yang terdampak.
- **Pengingat** muncul jika proyek tim baru belum punya anggota lain, karena mungkin yang dimaksud proyek personal.
- **Form tidak tertutup saat klik di luar kotak.** Jika form sudah diisi lalu ditutup (✕ / Esc / Batal), muncul pertanyaan *Buang perubahan?*.
- **Hapus proyek** harus dikonfirmasi dengan mengetik **HAPUS**.
- **Kanban:** setelah kartu digeser, muncul tombol **Urungkan** selama beberapa detik.

## Afiliasi, Monitoring & Peta Kesibukan

**Afiliasi menentukan siapa yang bisa melihat proyek, bukan jenis proyeknya (Tim/Personal).**

| Afiliasi | Manajemen & Super Admin | Semua anggota lain |
|---|---|---|
| CPHI, PIKAT, atau keduanya | Semuanya, termasuk nilai kontrak & reward | Tim, peran, durasi, tugas, milestone, deliverable, progres, target luaran, klien, partner, sumber dana, total jam |
| Tanpa Afiliasi | Proyek tim: hanya Super Admin. Proyek personal: tidak terlihat | Tidak terlihat |
| Belum diisi (proyek lama) | Sama seperti Tanpa Afiliasi. Manajemen hanya melihat jumlahnya | Tidak terlihat |

- Afiliasi **wajib** dipilih saat membuat proyek. Yang boleh mengubahnya: Team Lead atau pemilik proyek personal.
- Setelah memakai CPHI/PIKAT, afiliasi **hanya bisa dilepas oleh Super Admin** (Monitoring ▸ buka proyek ▸ **Ubah afiliasi**).
- **Proyek lama:** pemiliknya melihat pengingat di Dashboard. Klik **Lengkapi sekarang** untuk mengisi semuanya dalam satu form.
- Yang **tidak pernah** dikirim ke tim lain: nilai kontrak, reward, deskripsi, link dokumen, catatan tugas, dan isi timesheet. Penyaringan dilakukan di server.
- Melihat proyek tim lain bersifat hanya-baca. Mengubahnya tetap butuh role di proyek tersebut.

**Monitoring** (Manajemen & Super Admin)
- **Proyek:** tim, durasi & sisa waktu, progres, tugas terbuka/terlambat, honor yang belum dibayar. Klik untuk rinciannya.
- **Kesibukan orang:** beban tiap orang dan proyek yang ia ikuti.
- **Reward & pembayaran:** siapa yang harus dibayar, yang sudah dibayar, kontribusi ke institusi, sistem reward per proyek, dan anggota yang belum punya data reward.
- **Ekspor (Excel):** sheet Proyek, Tim, Tugas, dan Reward.

**Peta Kesibukan** (semua anggota): halaman yang sama tanpa reward dan nilai kontrak, diurutkan dari orang yang paling longgar.

Tingkat kesibukan = proyek aktif × 1,5 + tugas terbuka + deliverable terbuka × 1,5. Tanpa proyek aktif = Kosong, sampai 5 = Ringan, sampai 11 = Sedang, di atasnya = Tinggi. Hanya proyek berafiliasi yang dihitung.

**Reward**
- Di form proyek: **Sistem reward** dan **Ketentuan reward**.
- Di **Keuangan ▸ Personel**: reward non-uang, status pembayaran (Belum dibayar / Dibayar sebagian / Lunas), jumlah yang sudah dibayar, dan tanggal bayar.
- **Honor Saya:** setiap orang melihat honornya sendiri saja, tanpa catatan internal. Menu ini muncul jika ada honor yang tercatat untuknya.

**Mengangkat Manajemen:** Super Admin membuka **Tim & Akses**, memilih akun, lalu mengubah *Jenis akun* menjadi **Manajemen**.

## Kalender, Timesheet, Beban Kerja & Keuangan

**Kalender** (semua akun)
- Tampilan bulanan seperti Google Calendar, berisi milestone, deliverable, tugas, serta tanggal mulai dan akhir proyek, dengan warna berbeda per jenis.
- Filter per jenis dan opsi **Hanya milik saya**. Item yang sudah selesai dicoret.
- Klik item untuk membuka **rincian proyek** langsung di tab yang sesuai. Jika satu hari berisi lebih dari 3 item, muncul tombol "+n lainnya".
- Di HP, kalender tampil sebagai **agenda** per hari.

**Timesheet** (semua akun)
- Setiap orang mencatat jam kerjanya sendiri: tanggal, proyek, tugas (opsional), jumlah jam, dan keterangan. Desimal boleh pakai koma, misalnya "1,5".
- Tersedia ringkasan per minggu, grafik jam per hari, dan total per proyek. Tombol **Catat jam** juga ada di setiap detail proyek.

**Beban Kerja Tim** (Team Lead, Admin & Project Officer)
- Menampilkan anggota di bawah Anda: semua anggota di proyek tempat Anda menjadi **Team Lead**, serta Consultant, Researcher, dan Team Member di proyek tempat Anda menjadi **Admin** atau **Project Officer**.
- Data per anggota: tugas & deliverable terbuka, yang terlambat, jam kerja (minggu ini / bulan ini), dan indikator beban (Ringan / Sedang / Tinggi).
- Klik nama anggota untuk melihat rincian pekerjaan dan timesheet-nya. Bisa **diekspor ke Excel**.

**Keuangan** (diubah Team Lead & Admin, dilihat Adviser; role lain hanya menerima honornya sendiri di *Honor Saya*)
- **Per proyek**: pajak kontrak (%), institutional fee proyek (% dari nilai kontrak), biaya lain, dan **sisa anggaran**.
- **Per personel**: posisi, basis honor (Paket/Bulan/Hari/Jam/Termin/Kegiatan), tarif × volume, lalu potongan **pajak (%)**, **institutional fee (%)**, **sumbangan (%)**, dan **potongan lain (Rp)**. Hasil neto terlihat langsung saat mengisi. Personel eksternal tanpa akun juga bisa dimasukkan.
- **Isi dari susunan tim** membuat baris honor untuk semua anggota dengan potongan bawaan proyek.
- **Rekap per personel** menjumlahkan honor setiap orang di semua proyek yang Anda kelola.
- **Ekspor Excel (.xlsx)**:
  - per proyek: sheet *Ringkasan*, *Personel*, *Timesheet*;
  - semua proyek: *Rekap Proyek*, *Rekap Personel*, *Detail Personel*.
- Angka boleh diketik gaya Indonesia: `5.000.000`, `2,5`, atau `Rp 7.500.000`.
- Data tersimpan di sheet baru `Finance` dan `ProjectFinance`, sedangkan jam kerja di `Timesheets`. Ketiganya **dibuat otomatis**.

**Sembunyikan nominal**: tombol 👁 di kanan atas (atau di Tampilan & aksesibilitas) mengubah semua nilai uang menjadi "Rp ••••••". Berguna saat presentasi. Tersimpan per perangkat; file Excel tetap berisi angka asli.

**Login**: semua kolom password punya tombol 👁 untuk melihat atau menyembunyikan isinya.

## Link dokumen, tugas ↔ deliverable, kalender & riwayat

- **Link dokumen proyek**: isi di form proyek (folder Drive/OneDrive/SharePoint). "https://" ditambahkan otomatis. Tampil sebagai tombol **Dokumen proyek** di detail proyek dan ikon 🔗 di kartu proyek. Disimpan di kolom baru `docLink`.
- **Tugas sebagai bagian dari proyek & deliverable**:
  - Form tugas punya pilihan **Bagian dari proyek** (proyek Tim maupun Personal) dan **Deliverable terkait** (opsional). Daftar deliverable dan penanggung jawab menyesuaikan proyek yang dipilih.
  - Pengelola proyek bisa **memindahkan tugas** ke proyek lain yang juga mereka kelola.
  - Di tab Deliverable, tombol **+** membuat tugas yang langsung terkait ke deliverable tersebut, dan tiap deliverable menampilkan "x/y tugas selesai".
  - Jika deliverable dihapus, tugasnya tetap ada dan tautannya dilepas. Disimpan di kolom baru `deliverableId` pada sheet `Tasks`.
- **Kalender**: klik area kosong sebuah tanggal (atau tombol **+**) untuk membuat tugas dengan tenggat di tanggal itu. Di HP, kalender tampil sebagai **kotak-kotak tanggal**: titik berwarna menandai jenis jadwal, ketuk tanggal untuk melihat jadwalnya, lalu **Tambah tugas di tanggal ini**.
- **Aktivitas terbaru** di Dashboard dibatasi 5. Tombol **Lihat semua riwayat** membuka riwayat lengkap (500 terbaru) yang dikelompokkan per hari, bisa difilter per proyek dan dicari.

## Tampilan HP & aksesibilitas

**Di HP / layar kecil**
- **Navigasi bawah** berisi Beranda, Proyek, Kanban, Tugas Saya, dan **Lainnya** (membuka menu samping untuk Timeline, Tim & Akses, Ganti password, dan Keluar).
- Pilihan **Mode Tim / Personal** tampil tepat di bawah judul halaman.
- Form dan detail proyek terbuka sebagai lembar dari bawah, dan tombol **Simpan/Batal** selalu menempel di bawah layar.
- Tabel berubah menjadi kartu yang mudah dibaca, dan Kanban bisa digeser per kolom.
- Tombol berukuran minimal 44px agar mudah disentuh, dan kolom isian berukuran 16px agar layar tidak ter-zoom saat mengetik.

**Tampilan & aksesibilitas** (ikon orang ♿ di kanan atas, menu samping, atau tautan di halaman masuk):
- **Ukuran teks**: Normal, Besar, Lebih besar, Sangat besar (100% sampai 150%). Tata letak otomatis menyesuaikan, jadi teks besar di laptop kecil akan memakai tata letak versi HP agar tidak terpotong.
- **Tema**: Ikuti perangkat, Terang, atau Gelap.
- **Kontras tinggi**: teks abu-abu lebih gelap, garis dan tombol lebih tegas, dan tautan bergaris bawah.
- **Kurangi animasi**: mematikan efek gerak. Opsi ini juga otomatis aktif jika perangkat diatur "kurangi gerakan".
- Pengaturan langsung diterapkan dan tersimpan per perangkat.

**Keyboard & pembaca layar**: tautan "Lewati ke konten", fokus keyboard yang terlihat jelas, fokus tetap di dalam dialog yang terbuka, Esc untuk menutup, label untuk semua tombol ikon, dan notifikasi yang dibacakan oleh pembaca layar.

## Jika data tidak muncul di perangkat lain

Ketuk teks **● Tersinkron …** di pojok kanan atas untuk membuka panel **Status koneksi**, lalu bandingkan isinya di setiap perangkat:

| Yang terlihat | Penyebab | Solusi |
|---|---|---|
| Server (API_URL): *kosong → mode demo* | `index.html` di perangkat itu belum berisi API_URL | Isi `API_URL`, upload ulang, lalu muat ulang halaman |
| Versi server ❌ atau banner merah "Versi server berbeda" | Kode baru belum di-deploy | Deploy ▸ Manage deployments ▸ ✏️ Edit ▸ Version: **New version** ▸ Deploy |
| Pesan "Server meminta login Google" | Akses Web App bukan *Anyone* | Ubah ke **Who has access: Anyone**, lalu deploy ulang |
| **Database** berbeda antar perangkat | Ada lebih dari satu spreadsheet/Apps Script, atau API_URL berbeda | Pakai satu API_URL yang sama di semua perangkat |
| **Login sebagai** berbeda | Perangkat masuk dengan akun lain | Keluar, lalu masuk dengan email yang sama |
| "Proyek yang bisa Anda lihat" = 0 untuk anggota | Proyek dibuat di **Mode Personal** (privat), atau akun belum dimasukkan ke susunan tim | Pemilik: Edit proyek ▸ **Jenis proyek: Pindahkan ke Mode Tim**, lalu pilih role setiap anggota |

Catatan tambahan:
- Baris yang diketik manual di Google Sheets tanpa `id` akan otomatis diberi id. Proyek tanpa kolom `mode` dianggap proyek tim.
- Anggota yang diberi tugas atau deliverable tetap bisa melihat proyeknya, meskipun belum dimasukkan ke susunan tim.

## Struktur role

Ada dua tingkat role: **organisasi** (melekat pada akun) dan **proyek** (bisa berbeda di setiap proyek).

**A. Tingkat organisasi (jenis akun)**

| Fitur | Super Admin | Manajemen | Admin Organisasi | Anggota |
|---|---|---|---|---|
| Melihat semua proyek berafiliasi (tanpa reward) | ✅ | ✅ | ✅ | ✅ |
| Melihat nilai kontrak & reward semua proyek berafiliasi, ekspor Monitoring | ✅ | ✅ | — | — |
| Mengelola SEMUA proyek tim (walau bukan anggota) | ✅ setara Team Lead | — | — | — |
| Melihat proyek personal tanpa afiliasi milik orang lain | — | — | — | — |
| Melepas afiliasi proyek | ✅ | — | — | — |
| Setujui pendaftar, tambah/nonaktifkan akun, reset password | ✅ | — | ✅ kecuali Super Admin & Manajemen | — |
| Menunjuk / mencabut Super Admin & Manajemen | ✅ | — | — | — |
| Ringkasan mingguan via email | semua proyek tim | semua proyek berafiliasi | proyek tempat ia Team Lead | proyek tempat ia Team Lead |

- **Pemilik aplikasi** (email yang menjalankan Apps Script) **selalu Super Admin** dan tidak bisa dinonaktifkan. Super Admin bisa menunjuk orang lain menjadi Super Admin lewat **Tim & Akses**.
- Akun lama yang tertulis `Director` di sheet `Users` dianggap Super Admin, dan `Admin` dianggap Admin Organisasi.
- Super Admin punya pilihan **Semua proyek / Yang saya ikuti** di menu samping. Proyek yang tidak ia ikuti ditandai lencana **Super Admin**.

**B. Tingkat proyek (diatur Team Lead di "Susunan tim")**

| Fitur (di dalam satu proyek) | Team Lead | Admin | Project Officer | Adviser | Consultant, Researcher, Team Member |
|---|---|---|---|---|---|
| Melihat proyek & semua tugasnya | ✅ | ✅ | ✅ | ✅ | ✅ |
| Mengatur susunan tim, mengundang anggota | ✅ | — | — | — | — |
| Mengubah nilai kontrak, afiliasi, jenis proyek, hapus proyek | ✅ | — | — | — | — |
| Mengelola milestone, deliverable, tugas, link dokumen | ✅ | ✅ | ✅ | — | — |
| Melihat nilai kontrak & reward seluruh tim, ekspor Excel | ✅ | ✅ | — | ✅ | — |
| Mengubah honor, pajak, fee | ✅ | ✅ | — | — | — |
| Beban kerja & timesheet anggota | semua | pelaksana | pelaksana | — | — |
| Membuat tugas untuk diri sendiri, mencatat jam | ✅ | ✅ | ✅ | ✅ | ✅ |
| Update status tugas/deliverable | ✅ | ✅ | ✅ | miliknya | miliknya |

- *Pelaksana* = Consultant, Researcher, dan Team Member. Hak ketiganya sama; bedanya hanya sebutan perannya.
- Untuk mengubah hak sebuah role, ubah `MANAGE_ROLES`, `REWARD_ROLES`, atau `FINANCE_ROLES` di `Code.gs`, lalu deploy versi baru. Contoh: agar Project Officer melihat reward, tambahkan `ROLES.PO` ke `REWARD_ROLES`.
- **Admin** di sini hanya berlaku di proyek tersebut, berbeda dari **Admin Organisasi** yang mengurus akun.
- **Siapa pun bisa membuat proyek tim**, dan pembuatnya otomatis menjadi Team Lead. Satu proyek boleh punya lebih dari satu Team Lead (minimal satu).
- Role lama dibaca otomatis: Director → Team Lead, Admin Proyek → Admin, Technical Officer → Team Member.
- Susunan tim disimpan di kolom `team` sheet `Projects` (`USR-xxx:Team Lead; USR-yyy:Admin`). Proyek tanpa kolom ini dibaca dengan aturan: `ownerId` dan `leadId` → Team Lead, `memberIds` → Team Member.

## Menambah & mengundang anggota

- Form proyek hanya menampilkan orang yang sudah ada di tim. Untuk menambah orang, ketik minimal 2 huruf nama atau emailnya, pilih dari hasil pencarian, lalu tentukan role-nya.
- **Orang yang belum punya akun:** ketik alamat email lengkapnya, pilih **Undang**, lalu isi namanya.
- Team Lead juga bisa memakai tombol **Undang anggota** di detail proyek ▸ tab **Tim**.
- Orang baru menerima email berisi nama proyek, role, dan password sementara. Akunnya langsung aktif dan password wajib diganti saat pertama masuk. Pendaftar yang masih menunggu persetujuan otomatis aktif saat diundang.
- Super Admin dan Admin Organisasi menerima pemberitahuan setiap ada akun baru lewat undangan. Akun yang dinonaktifkan tidak bisa diaktifkan lewat undangan.
- Batas: 20 undangan akun baru per orang per 6 jam (`MAX_INVITES`). Jika email tidak sampai, orangnya bisa memakai **Lupa password**.

## Notifikasi email

| Kejadian | Penerima |
|---|---|
| Kode verifikasi pendaftaran / lupa password | Pendaftar / pengguna |
| Pendaftar baru menunggu persetujuan | Semua Super Admin & Admin Organisasi |
| Akun disetujui | Pendaftar |
| Diundang ke proyek (akun baru) | Orang yang diundang; Super Admin & Admin Organisasi diberi tahu |
| Akun dibuat admin / password direset | Anggota yang bersangkutan |
| Ditambahkan ke proyek / role diubah | Anggota yang bersangkutan (beserta role-nya) |
| Ditugaskan tugas atau deliverable | Penanggung jawab |
| Tugas/deliverable ditandai Selesai | Semua Team Lead proyek |
| Pengingat harian H-7, H-3, H-1, hari H, dan item terlambat | Penanggung jawab (1 email ringkasan per orang) |
| Ringkasan mingguan (Senin) | Setiap Team Lead (proyek yang ia pimpin); Manajemen (semua proyek berafiliasi); Super Admin (semua proyek tim) |

Kuota Workspace sekitar 1.500 penerima per hari. Untuk mengecek sisa kuota, jalankan fungsi `checkQuota()`. Jadwal pengingat bisa diubah lewat `CONFIG.REMINDER_DAYS`, lalu jalankan `installTriggers()` lagi.

## Catatan teknis

- **Sesi login** berlaku 6 jam dan diperpanjang otomatis setiap ada aktivitas. Setelah 5 kali salah password, akun dikunci selama 15 menit.
- **Kode verifikasi** berlaku 10 menit, maksimal 5 kali salah input, dan maksimal 5 permintaan kode per email per jam. Password pendaftar sudah di-hash sejak langkah 1.
- **Status akun** di kolom `active`: `yes` (aktif), `pending` (menunggu persetujuan), `no` (nonaktif/ditolak).
- **Password** disimpan dalam bentuk hash bersalt (SHA-256 berulang). Kolom hash disembunyikan di sheet `Users`.
- **Jangan mengubah urutan kolom** atau nama sheet secara manual. Mengedit isi sel secara manual (misalnya koreksi data) tetap aman.
- **Status** yang dipakai sistem: proyek (`Perencanaan, Berjalan, Ditunda, Selesai, Dibatalkan`), pekerjaan (`Belum Mulai, Dikerjakan, Review, Selesai`).
- **Kapasitas:** Sheets nyaman dipakai hingga beberapa ribu baris per sheet. Arsipkan `ActivityLog` secara berkala, misalnya per tahun.
- **Edit bersamaan** dilindungi `LockService`, sehingga simpan data dilakukan berurutan dan tidak saling menimpa.
