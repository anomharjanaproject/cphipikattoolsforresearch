# ProjectHub

Workspace manajemen proyek untuk konsultan & dosen: proyek tim/personal, milestone, deliverable, tugas, kalender, timesheet, beban kerja tim, keuangan (honor, pajak, institutional fee) + ekspor Excel, monitoring manajemen untuk proyek berafiliasi CPHI/PIKAT, notifikasi email, dan role bertingkat.

```
index.html  (GitHub Pages / hosting Anda) ──fetch──▶  apps-script/Code.gs  (Apps Script Web App) ──▶ Google Sheets
                                                              └──▶ MailApp (notifikasi & pengingat)
```

Versi: **2026.12.26-1** (`APP_VERSION` di `index.html` harus sama dengan `VERSION` di `Code.gs`).

## Isi repositori

| Path | Fungsi |
|---|---|
| `index.html` | Seluruh aplikasi web (satu file). Isi `API_URL` sebelum dipublikasikan. |
| `apps-script/Code.gs` | Backend: API, login, role, notifikasi email, pengingat terjadwal. |
| `apps-script/appsscript.json` | Manifest Apps Script (zona waktu WITA, V8, pengaturan Web App). |
| `apps-script/.claspignore` | Memastikan `clasp` hanya mengirim dua file di atas. |
| `.clasp.json.example` | Contoh konfigurasi `clasp` (salin menjadi `.clasp.json`). |
| `.github/workflows/apps-script.yml` | Push otomatis ke Apps Script setiap `apps-script/` berubah. |
| `docs/PANDUAN.md` | Panduan lengkap fitur, role, notifikasi, dan pemecahan masalah. |
| `.gitignore` | Mencegah kredensial & ekspor database ikut ter-commit. |

> ⚠️ **Jangan pernah meng-commit** file `.clasprc.json` (kredensial Google Anda) atau ekspor sheet database (berisi hash password). Keduanya sudah ada di `.gitignore`.

---

## 1. Siapkan Spreadsheet & Apps Script (sekali saja)

Lewati langkah ini jika Anda sudah punya spreadsheet **ProjectHub DB** yang berjalan; Anda cukup memperbarui kode (bagian 3).

1. Buat Google Spreadsheet baru, misalnya **ProjectHub DB**.
2. **Extensions ▸ Apps Script**. Proyek Apps Script ini terikat ke spreadsheet tersebut.
3. Masukkan kode dengan salah satu cara di bagian 3.
4. Di editor, pilih fungsi **`setup`** ▸ **Run**, lalu setujui izin. Sheet & trigger pengingat dibuat otomatis.
5. **Deploy ▸ New deployment ▸ Web app** → *Execute as:* **Me**, *Who has access:* **Anyone** → **Deploy**. Salin **Web app URL** (`…/exec`) dan **Deployment ID**.

## 2. Upload ke GitHub

**Lewat situs GitHub (tanpa Git):**
1. Buat repository baru, misalnya `projecthub` (boleh publik; tidak ada data di dalam kode).
2. **Add file ▸ Upload files** → seret **seluruh isi** folder ini (termasuk folder `.github`, `apps-script`, `docs`) → **Commit changes**.
   File berawalan titik (`.gitignore`, `.nojekyll`, `.github`) kadang tersembunyi di Finder/Explorer; tampilkan file tersembunyi agar ikut ter-upload.

**Lewat Git:**
```bash
cd projecthub
git init -b main
git add .
git commit -m "ProjectHub 2026.12.26-1"
git remote add origin https://github.com/USERNAME/projecthub.git
git push -u origin main
```

## 3. Push kode ke Google Apps Script

Pilih **salah satu** cara.

### Cara A — Salin-tempel (paling sederhana)
1. Buka editor Apps Script (dari spreadsheet: **Extensions ▸ Apps Script**).
2. Ganti seluruh isi `Code.gs` dengan isi `apps-script/Code.gs` ▸ **Save**.
3. **Deploy ▸ Manage deployments ▸ ✏️ Edit ▸ Version: New version ▸ Deploy** (URL `/exec` tetap sama).

### Cara B — `clasp` dari komputer Anda
Sekali saja:
1. Aktifkan **Google Apps Script API**: <https://script.google.com/home/usersettings> ▸ *On*.
2. Pasang clasp & login (butuh Node.js):
   ```bash
   npm install -g @google/clasp@2.4.2
   clasp login
   ```
3. Ambil **Script ID**: editor Apps Script ▸ ⚙️ **Project Settings** ▸ *IDs* ▸ Script ID.
4. Salin `.clasp.json.example` menjadi `.clasp.json`, lalu isi `scriptId`.

Setiap kali memperbarui kode:
```bash
clasp push                                   # kirim apps-script/Code.gs & appsscript.json
clasp deploy -i DEPLOYMENT_ID -d "update"    # aktifkan versi baru di URL /exec yang sama
```

> `clasp push` **menggantikan seluruh file** proyek Apps Script dengan isi folder `apps-script/`. Jika Anda pernah menambahkan file lain langsung di editor, pindahkan dulu ke folder ini.

### Cara C — Otomatis dengan GitHub Actions
Setiap commit yang mengubah `apps-script/` di branch `main` otomatis di-push dan (opsional) langsung di-deploy.

1. Lakukan langkah 1–2 dari Cara B di komputer Anda (aktifkan API & `clasp login`).
2. Di repository GitHub: **Settings ▸ Secrets and variables ▸ Actions ▸ New repository secret**, tambahkan:

   | Secret | Isi |
   |---|---|
   | `CLASPRC_JSON` | Seluruh isi file `~/.clasprc.json` (Windows: `C:\Users\NAMA\.clasprc.json`) yang dibuat oleh `clasp login` |
   | `SCRIPT_ID` | Script ID (Project Settings ▸ IDs) |
   | `DEPLOYMENT_ID` | *(opsional)* Deployment ID Web App, agar versi baru langsung aktif |

3. Buka tab **Actions** ▸ *Deploy Apps Script* ▸ **Run workflow** untuk percobaan pertama.

> `CLASPRC_JSON` memberi akses ke proyek Apps Script akun Anda. Simpan hanya sebagai *secret*, jangan di file. Jika suatu saat gagal karena token kedaluwarsa, jalankan `clasp login` lagi lalu perbarui secret tersebut.
> Deployment pertama (bagian 1 langkah 5) tetap dibuat manual di editor, karena izin "Anyone" harus disetujui pemilik.

## 4. Hubungkan halaman ke backend & publikasikan

1. Buka `index.html`, cari baris berikut (di awal blok `<script>`, sekitar baris 577) dan tempel Web app URL:
   ```js
   const API_URL = 'https://script.google.com/macros/s/XXXX/exec';
   ```
   Jika dibiarkan kosong, aplikasi berjalan dalam **mode demo** (data contoh, tidak tersimpan).
2. Publikasikan halaman, pilih salah satu:
   - **GitHub Pages**: *Settings ▸ Pages ▸ Deploy from a branch ▸ `main` / (root)*. Alamatnya `https://USERNAME.github.io/projecthub/`.
   - **Hosting Anda** (saat ini `https://cphi-pikat.com/projecthub/`): upload `index.html` ke folder tersebut.
3. Pastikan `CONFIG.APP_URL` di `apps-script/Code.gs` sama dengan alamat halaman tersebut, karena tombol "Buka ProjectHub" di email memakai alamat ini. Saat ini nilainya `https://cphi-pikat.com/projecthub/`.

## 5. Setelah memperbarui

- Muat ulang halaman di setiap perangkat. Jika muncul **banner merah "Versi server berbeda"**, berarti deployment belum diperbarui (`New version` / `clasp deploy -i …`).
- Ketuk **● Tersinkron …** di kanan atas untuk membuka panel **Status koneksi** (versi server, akun, database).
- Kolom & sheet baru (`team`, `docLink`, `deliverableId`, `affiliation`, `partners`, `fundingSource`, `outputs`, `rewardScheme`, `rewardNote`, `nonCash`, `payStatus`, `paidAmount`, `payDate`, `Timesheets`, `Finance`, `ProjectFinance`) dibuat otomatis; tidak perlu menjalankan `setup()` lagi.
- **Versi 2026.12.26-1:** role proyek menjadi Team Lead, Adviser, Admin, Project Officer, Consultant, Researcher, dan Team Member. Data lama dibaca otomatis, tanpa mengubah sheet. Hak tiap role diatur di `MANAGE_ROLES`, `REWARD_ROLES`, dan `FINANCE_ROLES` pada `Code.gs`.
- **Versi 2026.12.25-1:** perbarui `Code.gs` dan `index.html` bersamaan. Sesudahnya Super Admin menunjuk akun **Manajemen** di **Tim & Akses**, dan pemilik proyek melengkapi afiliasi lewat pengingat di Dashboard. Lihat *Afiliasi, Monitoring & Peta Kesibukan* di PANDUAN.
- Daftar organisasi diatur di `ORGS`, di `Code.gs` **dan** `index.html` (isinya harus sama).

Panduan fitur lengkap, struktur role, dan pemecahan masalah: **[docs/PANDUAN.md](docs/PANDUAN.md)**.
