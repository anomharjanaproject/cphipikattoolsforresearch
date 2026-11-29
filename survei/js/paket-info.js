/* paket-info.js — isi halaman paket layanan & tarif 2027.
 * Sumber: "Price List SKM Puskesmas 2027" dan "Usulan Tarif Survei Kepuasan Rumah Sakit 2027".
 * Batas teknis (kuota, mode, fitur) ada di Core.PAKET agar sama dengan yang ditegakkan server. */
const JT = 1e6;
const TARIF = {
  /* SKM Dalam Gedung Puskesmas: [sampel min, sampel maks (null = ke atas), laporan inti, laporan lengkap] */
  puskesmas: [[100, 200, 3.5 * JT, 6 * JT], [201, 300, 4.5 * JT, 7 * JT], [301, 400, 6.5 * JT, 8 * JT], [401, null, 7 * JT, 10 * JT]],
  tambahan: [
    { id: 'luar_gedung', nama: 'SKM Luar Gedung', sampel: '< 200', harga: 2.5 * JT, ket: 'Survei kepuasan kegiatan luar gedung (Posyandu, Pusling, kunjungan rumah).' },
    { id: 'spzi', nama: 'SPZI', sampel: '< 100', harga: 1 * JT, ket: 'Survei Persepsi Zona Integritas (13 pertanyaan) untuk WBK/WBBM.' },
    { id: 'sk_pegawai', nama: 'SK Pegawai', sampel: '< 100', harga: 1 * JT, ket: 'Survei Kepuasan Pegawai.' }
  ],
  /* Rumah sakit: [responden min, maks, tarif bawah, tarif atas (null = sesuai lingkup)] */
  rs: [[1, 400, 45 * JT, 45 * JT, 'Mulai Rp45 juta'], [401, 750, 45 * JT, 55 * JT], [751, 1000, 55 * JT, 65 * JT], [1001, 1500, 65 * JT, 80 * JT], [1501, 2000, 80 * JT, 120 * JT], [2001, null, null, null, 'Dihitung sesuai lingkup pekerjaan']]
};
const rp = n => 'Rp' + Math.round(n).toLocaleString('id-ID');
const jt = n => 'Rp' + (n / JT).toLocaleString('id-ID') + ' jt';
const fmtJuta = n => (n / JT).toLocaleString('id-ID');
const CAKUPAN_INTI = 'IKM, tren IKM, saran dan masukan, diskusi, RTL, serta dataset untuk INM atau penyusunan dengan format Bagor.';
const KETENTUAN = ['Harga belum termasuk pajak.', 'Harga sudah termasuk pencetakan laporan, presentasi hasil, dan revisi sampai sesuai dengan ruang lingkup yang disepakati.', 'Tarif tambahan berlaku sebagai add-on dalam rangkaian pekerjaan SKM Puskesmas.'];
const DASAR_RS = [
  ['Jenis dan lokasi survei', 'SKM, SPZI, atau survei lainnya. Kegiatan di dalam dan di luar gedung dirinci sesuai lokasi dan jadwal kunjungan.'],
  ['Sampel dan unit layanan', 'Target responden per unit disepakati, unit yang harus dikunjungi dicatat, serta jam layanan atau sif yang perlu dijangkau.'],
  ['Kuesioner', 'Format skm.go.id, SKM 9 pertanyaan, SPZI 13 pertanyaan, kuesioner lengkap CPHI, Survei Kepuasan Pegawai, atau Survei Kepuasan Peserta Didik. Durasi pengisian dipakai untuk memperkirakan target responden per petugas per hari.'],
  ['Petugas dan hari lapangan', 'Biaya lapangan = jumlah petugas × hari bertugas × tarif harian, ditambah biaya perjalanan sesuai lokasi dan jumlah kunjungan.'],
  ['Unit analisis dan laporan', 'Jumlah unit dengan hasil tersendiri disepakati, meski seluruhnya dimuat dalam satu dokumen: rekap RS, tabel per unit, serta pembahasan per unit (tren, masukan pasien, rencana tindak lanjut).']
];

/* Perkiraan biaya */
function tarifPuskesmas(sampel, lengkap) {
  const n = Math.max(1, +sampel || 0);
  const t = TARIF.puskesmas.find(r => n >= r[0] && (r[1] === null || n <= r[1])) || TARIF.puskesmas[0]; // < 100 memakai tarif terendah
  return { harga: lengkap ? t[3] : t[2], tier: t[1] === null ? `> ${t[0] - 1}` : `${t[0]}–${t[1]}` };
}
function tarifRS(n) {
  n = Math.max(1, +n || 0);
  const t = TARIF.rs.find(r => n >= r[0] && (r[1] === null || n <= r[1]));
  if (!t[2]) return { teks: t[4], kustom: true, tier: '> 2.000' };
  return { bawah: t[2], atas: t[3], teks: t[4] || (t[2] === t[3] ? 'Mulai ' + jt(t[2]).replace(' jt', ' juta') : `Rp${fmtJuta(t[2])}–${fmtJuta(t[3])} juta`), tier: `${t[0].toLocaleString('id-ID')}–${t[1].toLocaleString('id-ID')}` };
}

const PAKET_INFO = {
  uji_coba: {
    ico: 'gift', warna: ['#0ea5e9', '#22d3ee'], label: 'Coba dulu',
    tagline: 'Coba seluruh alur SKM, dari kuesioner sampai laporan, tanpa biaya selama 30 hari.',
    untuk: 'Puskesmas, klinik, atau rumah sakit yang ingin menilai aplikasi sebelum memesan layanan survei.',
    fitur: ['Template SKM standar 9 unsur PermenPAN-RB 14/2017', 'Form builder + skip logic lengkap', 'Link, QR code, kiosk & mode enumerator', 'Dashboard IKM dengan n dan %', 'Contoh laporan lengkap Bab I–V', 'Panduan 5 langkah & tur di setiap halaman'],
    tidak: ['Maksimal 50 respons', 'Enumerator & analisis oleh CPHI', 'Dashboard publik & impor data'],
    kasus: [
      { judul: 'Puskesmas yang baru pertama kali melakukan SKM digital', isi: 'Petugas loket dan perawat mencoba survei di tablet ruang tunggu dengan 30–50 responden, lalu mencetak contoh laporan untuk lokakarya mini sebelum mengajukan anggaran SKM.' },
      { judul: 'Rumah sakit menyiapkan instrumen baru', isi: 'Komite mutu menyusun survei pengalaman pasien dengan pertanyaan bercabang (mis. pertanyaan persalinan hanya untuk pasien obstetri) dan menguji alurnya bersama 10–20 pasien.' }
    ],
    alur: ['Daftar sebagai Project Koordinator dan pilih Uji Coba', 'Admin CPHI menyetujui akun', 'Ikuti panduan 5 langkah di aplikasi', 'Coba pengisian lewat QR, kiosk, atau wawancara', 'Pesan paket SKM bila cocok — data uji coba tetap tersimpan'],
    faq: [['Apa yang terjadi setelah 30 hari?', 'Proyek dan laporan tetap bisa dibuka, tetapi survei tidak menerima jawaban baru sampai paket SKM dipesan.']]
  },
  puskesmas_inti: {
    ico: 'hosp', warna: ['#0572b5', '#00b8e4'], label: 'Puskesmas', segmen: 'puskesmas',
    tagline: 'SKM dalam gedung oleh tim CPHI dengan laporan inti siap pakai untuk akreditasi dan INM.',
    untuk: 'Puskesmas yang membutuhkan SKM per periode (semester/tahun) dengan laporan ringkas namun lengkap secara substansi.',
    fitur: ['Pengumpulan data SKM dalam gedung oleh enumerator CPHI', 'Aplikasi Survey Master selama periode survei', 'Laporan inti: ' + CAKUPAN_INTI, 'Pencetakan laporan & presentasi hasil', 'Revisi sampai sesuai ruang lingkup', 'Dashboard publik & pengisian lewat QR/kiosk'],
    tidak: ['Laporan lengkap naratif (lihat paket Laporan Lengkap)'],
    kasus: [
      { judul: 'SKM semesteran untuk akreditasi', isi: 'Puskesmas dengan ±250 responden per semester memesan Laporan Inti (Rp4,5 jt). Hasil IKM, tren, saran, dan RTL dipakai langsung sebagai bukti elemen penilaian akreditasi dan dataset INM.' },
      { judul: 'Pelaporan INM bulanan', isi: 'Data kepuasan dari aplikasi diekspor ke format yang dibutuhkan untuk Indikator Nasional Mutu, tanpa rekap ulang manual.' },
      { judul: 'Paket hemat dengan add-on', isi: 'SKM dalam gedung + SPZI (Rp1 jt) untuk persiapan Zona Integritas dalam satu rangkaian pekerjaan.' }
    ],
    alur: ['Sepakati jumlah sampel dan jenis laporan', 'Siapkan unit layanan & kuesioner di aplikasi', 'Enumerator CPHI mengumpulkan data dalam gedung', 'Validasi data & penyusunan laporan inti', 'Presentasi hasil & penyerahan laporan cetak'],
    faq: [['Bagaimana bila sampel di bawah 100?', 'Dikenakan tarif kelompok terendah (100–200 responden).'], ['Apakah bisa naik ke laporan lengkap?', 'Bisa, cukup membayar selisih tarif sesuai kelompok sampel.']]
  },
  puskesmas_lengkap: {
    ico: 'doc', warna: ['#0f766e', '#2dd4bf'], label: 'Paling lengkap', segmen: 'puskesmas',
    tagline: 'SKM dalam gedung dengan laporan lengkap: narasi analitis, pembahasan, dan referensi ilmiah.',
    untuk: 'Puskesmas yang membutuhkan dokumen analisis mendalam untuk akreditasi, perencanaan, atau publikasi.',
    fitur: ['Semua isi paket Laporan Inti', 'Laporan lengkap Bab I–V: narasi, analisis kesenjangan, pembahasan per unsur & unit', 'Dikaitkan dengan literatur & referensi ilmiah', 'Analisis tema saran & rencana tindak lanjut terperinci', 'Pencetakan, presentasi & revisi sesuai lingkup'],
    tidak: [],
    kasus: [
      { judul: 'Puskesmas menuju akreditasi paripurna', isi: 'Dengan ±350 responden (Rp8 jt), laporan lengkap memuat pembahasan tiap unsur, perbandingan unit, dan RTL yang dapat langsung dipakai sebagai dokumen telusur surveior.' },
      { judul: 'Bahan Musrenbang & perencanaan', isi: 'Pembahasan berbasis literatur membantu Puskesmas menyusun usulan perbaikan layanan yang argumentatif untuk perencanaan tahunan.' },
      { judul: 'SKM dalam & luar gedung', isi: 'SKM dalam gedung + SKM Luar Gedung (Rp2,5 jt) untuk menilai kepuasan kegiatan Posyandu dan pelayanan keliling dalam satu laporan.' }
    ],
    alur: ['Sepakati jumlah sampel, unit & add-on', 'Siapkan instrumen (SKM 9 unsur / kuesioner lengkap CPHI)', 'Pengumpulan data oleh enumerator CPHI', 'Analisis & penulisan laporan lengkap', 'Presentasi hasil, revisi, dan laporan cetak'],
    faq: [['Apa beda laporan inti dan lengkap?', 'Laporan inti berisi ' + CAKUPAN_INTI + ' Laporan lengkap menambahkan narasi analitis, pembahasan mendalam, dan kaitan dengan literatur ilmiah.']]
  },
  rumah_sakit: {
    ico: 'shield', warna: ['#7c3aed', '#a78bfa'], label: 'Rumah sakit', segmen: 'rs',
    tagline: 'Survei kepuasan rumah sakit per periode, dengan analisis rekap RS dan pembahasan per unit layanan.',
    untuk: 'Rumah sakit pemerintah maupun swasta yang membutuhkan SKM/SPZI dengan sampel besar dan banyak unit layanan.',
    fitur: ['Perencanaan sampel per unit, jam layanan & sif', 'Pilihan kuesioner: skm.go.id, SKM 9 pertanyaan, SPZI 13 pertanyaan, kuesioner lengkap CPHI, Survei Kepuasan Pegawai, Survei Kepuasan Peserta Didik', 'Enumerator CPHI di dalam & luar gedung', 'Rekap RS, tabel per unit, pembahasan per unit (tren, masukan pasien, RTL)', 'Dashboard internal & publik, laporan PDF/Word/Excel'],
    tidak: [],
    kasus: [
      { judul: 'RSUD menyiapkan survei akreditasi', isi: '±600 responden di rawat jalan, rawat inap, IGD, dan penunjang (Rp45–55 juta). Manajemen memantau kemajuan harian lewat aplikasi dan menerima laporan dengan pembahasan per unit.' },
      { judul: 'RS pendidikan', isi: 'SKM pasien + Survei Kepuasan Peserta Didik untuk evaluasi layanan pendidikan klinik, dihitung sesuai lingkup.' },
      { judul: 'RS menuju WBK/WBBM', isi: 'SKM + SPZI 13 pertanyaan dalam satu periode, dengan analisis terpisah untuk kebutuhan Zona Integritas.' }
    ],
    alur: ['Diskusi lingkup: jenis survei, unit, target sampel', 'Penawaran berdasarkan petugas × hari lapangan', 'Pengumpulan data per unit & sif', 'Analisis rekap RS dan per unit', 'Laporan, presentasi & tindak lanjut'],
    faq: [['Bagaimana tarif dihitung?', 'Berdasarkan jumlah responden per periode, lalu disesuaikan dengan jenis & lokasi survei, kuesioner, jumlah petugas dan hari lapangan, serta jumlah unit analisis.'], ['Lebih dari 2.000 responden?', 'Dihitung sesuai lingkup pekerjaan — hubungi kami untuk penawaran.']]
  },
  enterprise: {
    ico: 'map', warna: ['#0f172a', '#334155'], label: 'Kustom',
    tagline: 'Untuk Dinas Kesehatan, jejaring RS, atau kebutuhan di luar tabel tarif.',
    untuk: 'Dinas Kesehatan kabupaten/kota/provinsi, grup rumah sakit, atau survei > 2.000 responden.',
    fitur: ['Banyak Puskesmas/RS dalam satu dashboard wilayah', 'Proyek, fasilitas & respons tanpa batas', 'Backend di Google Workspace milik instansi (opsional)', 'Instrumen & analisis lanjutan oleh CPHI', 'Pelatihan & pendampingan'],
    tidak: [],
    kasus: [
      { judul: 'SKM serentak seluruh Puskesmas kabupaten', isi: 'Dinkes memakai satu proyek dengan instrumen yang sama; setiap Puskesmas melihat datanya sendiri, Dinkes melihat peringkat dan laporan agregat.' },
      { judul: 'Survei tematik lintas program', isi: 'Survei kepuasan imunisasi, PTM, atau layanan lain dengan tim dan hak akses berbeda per proyek.' }
    ],
    alur: ['Diskusi kebutuhan', 'Penawaran sesuai lingkup', 'Konfigurasi & pelatihan', 'Pelaksanaan survei', 'Laporan & pendampingan'],
    faq: [['Bisa dipasang di akun Google instansi?', 'Bisa, sehingga data sepenuhnya milik instansi.']]
  }
};
const PAKET_URUT = ['uji_coba', 'puskesmas_inti', 'puskesmas_lengkap', 'rumah_sakit', 'enterprise'];
function hargaPaket(p) {
  if (p.harga === null || p.harga === undefined) return 'Hubungi kami';
  if (!p.harga) return 'Gratis';
  return (p.mulai ? 'mulai ' : '') + jt(p.harga);
}
