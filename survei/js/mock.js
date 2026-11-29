/* mock.js — MODE DEMO: adapter penyimpanan localStorage untuk Server (js/server.js).
 * Logika backend sama persis dengan Google Apps Script; hanya penyimpanannya yang berbeda. */
const Mock = (() => {
  const KEY = 'skm_demo_db_v7';
  const DEMO_PW = 'demo1234';
  let db = null;

  function h(pw, salt) { let x = 2166136261; const s = salt + '|' + pw; for (let r = 0; r < 3; r++) for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i) + r; x = Math.imul(x, 16777619); } return 'demo$' + (x >>> 0).toString(16); }
  const clone = o => JSON.parse(JSON.stringify(o));
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'x' + Math.random().toString(36).slice(2) + Date.now().toString(36));

  function load() {
    if (db) return db;
    try { db = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { db = null; }
    if (!db) { db = seed(); save(); }
    return db;
  }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) { console.warn('Penyimpanan demo penuh', e); } }
  function reset() { localStorage.removeItem(KEY); db = null; load(); }

  /* ---------- Adapter DB untuk Server ---------- */
  const cache = {};
  const DB = {
    rows: t => clone(load()[t] || []),
    upsert(t, obj, key) {
      const list = load()[t] || (load()[t] = []);
      const i = list.findIndex(x => String(x[key]) === String(obj[key]));
      const o = {}; Object.keys(obj).forEach(k => { if (obj[k] !== undefined) o[k] = obj[k]; });
      if (t === 'users' && typeof o.faskes_ids === 'string') try { o.faskes_ids = JSON.parse(o.faskes_ids); } catch (e) { }
      if (i >= 0) list[i] = Object.assign(list[i], o); else list.push(o);
      save(); return obj;
    },
    remove(t, key, val) { load()[t] = (load()[t] || []).filter(x => String(x[key]) !== String(val)); save(); },
    schema: row => clone(row.schema || {}),
    putSchema: f => clone(f),
    resp: {
      list: f => clone(load().responses[f.id] || []),
      count: f => (load().responses[f.id] || []).length,
      append(f, rows) { (load().responses[f.id] = load().responses[f.id] || []).push(...clone(rows)); save(); },
      update(f, id, patch) { const x = (load().responses[f.id] || []).find(y => y.id === id); if (!x) throw new Error('Respons tidak ditemukan'); Object.assign(x, patch); save(); },
      remove(f, id) { load().responses[f.id] = (load().responses[f.id] || []).filter(y => y.id !== id); save(); }
    },
    hash: h, uuid, now: () => new Date().toISOString(),
    token: { issue: e => 'demo.' + e, verify: t => (t && t.indexOf('demo.') === 0 ? t.slice(5) : null) },
    cache: { get: k => cache[k] && cache[k].x > Date.now() ? cache[k].v : null, put: (k, v, s) => { cache[k] = { v, x: Date.now() + s * 1000 }; }, remove: k => { delete cache[k]; } },
    lock: fn => fn(),
    saveMedia: d => d,
    newPeriodStore: p => 'demo_' + (p.id || uuid().slice(0, 6)),
    uploadPublic: dataUrl => ({ url: dataUrl }),
    audit: () => { }
  };

  /* ---------- Data contoh ---------- */
  function rnd(a) { return a[Math.floor(Math.random() * a.length)]; }
  function seed() {
    const D = window.DEMO_DATA;
    const d = { users: [], projects: [], members: [], invites: [], tasks: [], orders: [], faskes: [], units: [], forms: [], periods: [], settings: [], responses: {} };
    const now = new Date().toISOString();
    d.settings = Object.entries({
      app_nama: 'Survey Master by PUI-PT CPHI Universitas Udayana', instansi: 'Dinas Kesehatan Kota Maju', alamat: 'Jl. Sehat Sejahtera No. 1, Kota Maju',
      kota: 'Kota Maju', telepon: '(0361) 123456', email: 'dinkes@kotamaju.go.id', website: 'dinkes.kotamaju.go.id',
      logo: 'icons/logo.png', logo_ikon: 'icons/logo-icon.png', logo_mitra: 'icons/logo-mitra.png', warna: '#0572b5', warna_2: '#00b8e4',
      kepala_dinas: 'dr. Nama Kepala Dinas, M.Kes', nip_kepala_dinas: '19700101 199803 1 001', kontak_url: 'https://yayasan-pikat.org/', kontak_wa: '0895-1990-2112'
    }).map(([key, value]) => ({ key, value }));

    const U = (email, nama, role, status, extra) => Object.assign({ email, nama, role, faskes_ids: [], aktif: status === 'disetujui', status, telepon: '', catatan: '', instansi: '', paket: '', kuota_proyek: '', paket_berakhir: '', minta: role, salt: email, pass_hash: h(DEMO_PW, email), harus_ganti: false, dibuat: now }, extra || {});
    d.users = [
      U('superadmin@demo.id', 'Super Admin', 'superadmin', 'disetujui'),
      U('koordinator@demo.id', 'Koordinator Dinkes Kota Maju', 'koordinator', 'disetujui', { paket: 'enterprise', kuota_proyek: 10, instansi: 'Dinas Kesehatan Kota Maju' }),
      U('datamanager@demo.id', 'Data Manager', 'pengguna', 'disetujui'),
      U('enumerator@demo.id', 'Enumerator Lapangan', 'pengguna', 'disetujui'),
      U('kadinkes@demo.id', 'Kepala Dinas (Pengamat)', 'pengguna', 'disetujui'),
      U('pkm.sejahtera@demo.id', 'dr. Ayu — Puskesmas Sejahtera', 'pengguna', 'menunggu', { minta: 'koordinator', paket: 'puskesmas_inti', instansi: 'Puskesmas Sejahtera', telepon: '0812xxxx3333', catatan: 'SKM semester I 2027, ±250 responden, laporan inti + SPZI.' }),
      U('siti.perawat@demo.id', 'Siti Aminah', 'pengguna', 'menunggu', { minta: 'pengguna', telepon: '0812xxxx1111', catatan: 'Perawat Poli Umum, calon enumerator.' })
    ];

    /* Proyek 1 — SKM Puskesmas Kota Maju (534 respons) */
    const P1 = 'pj_kotamaju', P2 = 'pj_kia', P3 = 'pj_rsud';
    d.projects = [
      { id: P1, nama: 'SKM Puskesmas Kota Maju — Semester II 2026', deskripsi: 'Survei Kepuasan Masyarakat instrumen standar PermenPAN-RB 14/2017 di 8 unit layanan.', pemilik: 'koordinator@demo.id', tahap: 'analisis', warna: '#0572b5', dashboard_publik: true, isi_publik: true, paket: 'enterprise', arsip: false, dibuat: '2026-06-20T08:00:00Z', diubah: now },
      { id: P2, nama: 'Survei Pengalaman Pasien KIA', deskripsi: 'Contoh instrumen baru dengan skip logic: pertanyaan kehamilan hanya untuk perempuan 15–49 tahun, kolom hitung usia kehamilan & HPL.', pemilik: 'koordinator@demo.id', tahap: 'pengumpulan', warna: '#be185d', dashboard_publik: false, isi_publik: true, paket: 'enterprise', arsip: false, dibuat: '2026-10-01T08:00:00Z', diubah: now },
      { id: P3, nama: 'SKM RSUD Kota Maju 2027', deskripsi: 'Persiapan survei tahunan rumah sakit.', pemilik: 'koordinator@demo.id', tahap: 'persiapan', warna: '#7c3aed', dashboard_publik: false, isi_publik: false, paket: 'enterprise', arsip: false, dibuat: now, diubah: now }
    ];
    d.members = [
      { id: 'mb_1', project_id: P1, email: 'datamanager@demo.id', peran: 'datamanager', ditambah_oleh: 'koordinator@demo.id', dibuat: now },
      { id: 'mb_2', project_id: P1, email: 'enumerator@demo.id', peran: 'enumerator', ditambah_oleh: 'koordinator@demo.id', dibuat: now },
      { id: 'mb_3', project_id: P1, email: 'kadinkes@demo.id', peran: 'pengamat', ditambah_oleh: 'koordinator@demo.id', dibuat: now },
      { id: 'mb_4', project_id: P2, email: 'enumerator@demo.id', peran: 'enumerator', ditambah_oleh: 'koordinator@demo.id', dibuat: now },
      { id: 'mb_5', project_id: P2, email: 'datamanager@demo.id', peran: 'datamanager', ditambah_oleh: 'koordinator@demo.id', dibuat: now }
    ];

    d.faskes.push({ id: 'fk_1', project_id: P1, kode: 'PKM-KM01', nama: 'Puskesmas Kota Maju', jenis: 'Puskesmas', alamat: 'Jl. Merdeka No. 10, Kota Maju', telepon: '(0361) 654321', kepala: 'dr. Kepala Puskesmas Kota Maju', nip_kepala: '19800202 200501 2 002', logo: '', aktif: true });
    (D ? D.units : ['Pendaftaran', 'Poli Umum', 'Poli KIA/KB', 'Poli Gigi', 'Poli Lansia', 'Laboratorium', 'Farmasi', 'UGD'])
      .forEach((n, i) => d.units.push({ id: 'un_' + (i + 1), project_id: P1, faskes_id: 'fk_1', nama: n, aktif: true }));
    d.periods.push({ id: 'pr_2', project_id: P1, nama: 'Semester II 2026', mulai: '2026-07-01', selesai: '2026-12-31', spreadsheet_id: 'demo', aktif: true });

    const f = Core.templateStandar();
    Object.assign(f, { id: 'fm_skm', judul: 'SKM Puskesmas Kota Maju — Semester II 2026', status: 'aktif', periode_id: 'pr_2', dashboard_publik: true, faskes_mode: 'satu', faskes_ids: ['fk_1'], populasi: 18500, project_id: P1 });
    d.forms.push({ id: f.id, project_id: P1, judul: f.judul, status: f.status, tipe: f.tipe, periode_id: f.periode_id, dashboard_publik: true, schema: f, dibuat_oleh: 'koordinator@demo.id', diubah: now });
    const MODES = ['enumerator', 'responden', 'kiosk'];
    d.responses[f.id] = (D ? D.rows : []).map((r, i) => {
      const data = { umur: r[4], jk: String(r[5]), pendidikan: String(r[6]), pekerjaan: String(r[7]), bayar: String(r[8]) };
      String(r[9]).split('').forEach((s, k) => data['u' + (k + 1)] = s);
      if (r[10]) data.saran = D.saran[r[10] - 1];
      return { id: 'r_' + i, client_uuid: 'seed_' + i, ts: new Date(r[0]).toISOString(), form_id: f.id, periode_id: 'pr_2', faskes_id: 'fk_1', unit_id: 'un_' + (r[1] + 1), mode: MODES[r[2]], petugas: r[2] === 0 ? 'enumerator@demo.id' : '', status: r[3] ? 'valid' : 'baru', data };
    });

    /* Proyek 2 — Survei KIA (contoh skip logic) */
    d.faskes.push({ id: 'fk_kia', project_id: P2, kode: 'PKM-KM01', nama: 'Puskesmas Kota Maju', jenis: 'Puskesmas', alamat: 'Jl. Merdeka No. 10', aktif: true });
    ['Poli KIA/KB', 'Poli Umum', 'Imunisasi'].forEach((n, i) => d.units.push({ id: 'uk_' + (i + 1), project_id: P2, faskes_id: 'fk_kia', nama: n, aktif: true }));
    const kia = formKIA(P2);
    d.forms.push({ id: kia.id, project_id: P2, judul: kia.judul, status: 'aktif', tipe: 'custom', periode_id: '', dashboard_publik: true, schema: kia, dibuat_oleh: 'koordinator@demo.id', diubah: now });
    d.responses[kia.id] = contohKIA(kia);

    /* Tugas tim */
    const T = (pid, judul, pic, status, tenggat, extra) => Object.assign({ id: 'tk_' + Math.random().toString(36).slice(2, 8), project_id: pid, judul, deskripsi: '', pic, tenggat, status, prioritas: 'sedang', target: '', capaian: '', dibuat_oleh: 'koordinator@demo.id', dibuat: now, urutan: 0 }, extra || {});
    d.tasks = [
      T(P1, 'Validasi data respons Oktober', 'datamanager@demo.id', 'proses', '2026-12-05', { prioritas: 'tinggi', deskripsi: 'Tandai valid/tolak data masuk, cek duplikasi.' }),
      T(P1, 'Kumpulkan 60 responden Poli Umum', 'enumerator@demo.id', 'selesai', '2026-11-15', { target: 60, capaian: 60 }),
      T(P1, 'Tambahan 40 responden Farmasi & UGD', 'enumerator@demo.id', 'proses', '2026-12-10', { target: 40, capaian: 18 }),
      T(P1, 'Susun laporan lengkap & RTL', 'koordinator@demo.id', 'belum', '2026-12-20', { prioritas: 'tinggi' }),
      T(P1, 'Publikasi hasil IKM di website', 'koordinator@demo.id', 'belum', '2026-12-31'),
      T(P2, 'Uji coba instrumen KIA (10 responden)', 'enumerator@demo.id', 'proses', '2026-12-03', { target: 10, capaian: 6 }),
      T(P2, 'Review skip logic kehamilan', 'koordinator@demo.id', 'selesai', '2026-11-20'),
      T(P3, 'Siapkan daftar unit layanan RSUD', 'koordinator@demo.id', 'belum', '2027-01-10')
    ];
    d.orders = [
      { id: 'od_1', nama: 'dr. Bagus', instansi: 'RSUD Kabupaten Contoh', email: 'mutu@rsud-contoh.id', telepon: '0813xxxx4444', paket: 'rumah_sakit', pesan: '[Perkiraan: 600 responden: Rp45–55 juta] Butuh survei independen untuk akreditasi Maret 2027.', status: 'baru', catatan_admin: '', dibuat: now },
      { id: 'od_2', nama: 'Kasubag Program', instansi: 'Dinkes Kabupaten Sentosa', email: 'program@dinkes-sentosa.id', telepon: '0812xxxx5555', paket: 'enterprise', pesan: '24 Puskesmas, mohon penawaran.', status: 'diproses', catatan_admin: 'Jadwalkan demo 5 Des', dibuat: now }
    ];
    return d;
  }

  function O(arr) { return arr.map((l, i) => ({ v: String(i + 1), l })); }
  function formKIA(pid) {
    const q = [
      { id: 'h_awal', tipe: 'halaman', label: 'Data Responden' },
      { id: 'umur', tipe: 'angka', label: 'Umur responden (tahun)', wajib: true, min: 10, max: 100, kategori: 'profil', peran: 'umur', akhiri: { gabung: 'dan', syarat: [{ q: 'umur', op: '<', v: 15 }], pesan: 'Terima kasih. Survei ini ditujukan untuk responden berusia 15 tahun ke atas.', status: 'tidak_memenuhi' } },
      { id: 'jk', tipe: 'pilihan', label: 'Jenis kelamin', wajib: true, kategori: 'profil', opsi: [{ v: '1', l: 'Laki-laki', lompat: 'h_nilai' }, { v: '2', l: 'Perempuan' }] },
      { id: 'h_kia', tipe: 'halaman', label: 'Kesehatan Ibu', logika: { gabung: 'dan', syarat: [{ q: 'jk', op: '=', v: '2' }, { q: 'umur', op: 'antara', v: 15, v2: 49 }] } },
      { id: 'info_kia', tipe: 'catatan', label: 'Bagian ini hanya muncul untuk responden perempuan usia 15–49 tahun.' },
      { id: 'hamil', tipe: 'ya_tidak', label: 'Apakah Ibu sedang hamil saat ini?', wajib: true },
      { id: 'hpht', tipe: 'tanggal', label: 'Tanggal hari pertama haid terakhir (HPHT)', hint: 'Perkiraan bila tidak ingat pasti', wajib: true, logika: { gabung: 'dan', syarat: [{ q: 'hamil', op: '=', v: '1' }] } },
      { id: 'uk', tipe: 'hitung', label: 'Usia kehamilan (minggu)', rumus: 'minggu_antara(hpht, _tanggal)', desimal: 0, tampil_nilai: true, logika: { gabung: 'dan', syarat: [{ q: 'hamil', op: '=', v: '1' }] } },
      { id: 'hpl', tipe: 'hitung', label: 'Hari perkiraan lahir (HPL)', rumus: "tambah_hari(hpht, 280)", tampil_nilai: true, logika: { gabung: 'dan', syarat: [{ q: 'hamil', op: '=', v: '1' }] } },
      { id: 'trimester', tipe: 'hitung', label: 'Trimester', rumus: 'jika(uk < 14, 1, jika(uk < 28, 2, 3))', desimal: 0, tampil_nilai: true, logika: { gabung: 'dan', syarat: [{ q: 'hamil', op: '=', v: '1' }] } },
      { id: 'anc', tipe: 'pilihan', label: 'Berapa kali Ibu sudah melakukan pemeriksaan kehamilan (ANC) pada kehamilan ini?', wajib: true, logika: { gabung: 'dan', syarat: [{ q: 'hamil', op: '=', v: '1' }] }, opsi: O(['Belum pernah', '1–3 kali', '4–5 kali', '6 kali atau lebih']) },
      { id: 'alasan_anc', tipe: 'paragraf', label: 'Apa alasan Ibu belum memeriksakan kehamilan di usia kehamilan {uk} minggu?', wajib: false, logika: { gabung: 'dan', syarat: [{ q: 'anc', op: '=', v: '1' }, { q: 'uk', op: '>=', v: 12 }] } },
      { id: 'keluhan', tipe: 'kotakcentang', label: 'Keluhan yang Ibu rasakan bulan ini', opsi: [{ v: '1', l: 'Mual/muntah', tampil: { gabung: 'dan', syarat: [{ q: 'hamil', op: '=', v: '1' }] } }, { v: '2', l: 'Bengkak pada kaki', tampil: { gabung: 'dan', syarat: [{ q: 'trimester', op: '>=', v: 2 }] } }, { v: '3', l: 'Nyeri haid', tampil: { gabung: 'dan', syarat: [{ q: 'hamil', op: '=', v: '0' }] } }, { v: '4', l: 'Pusing' }, { v: '5', l: 'Tidak ada keluhan' }] },
      { id: 'kb', tipe: 'pilihan', label: 'Metode KB yang saat ini digunakan', logika: { gabung: 'dan', syarat: [{ q: 'hamil', op: '=', v: '0' }] }, opsi: O(['Tidak ber-KB', 'Pil', 'Suntik', 'Implan', 'IUD', 'Lainnya']) },
      { id: 'h_nilai', tipe: 'halaman', label: 'Penilaian Layanan' },
      { id: 'puas', tipe: 'rating', label: 'Seberapa puas Anda dengan layanan di {_unit} hari ini?', wajib: true, max: 5 },
      { id: 'nps', tipe: 'skala_linear', label: 'Seberapa mungkin Anda merekomendasikan Puskesmas ini kepada keluarga atau teman?', wajib: true, min: 0, max: 10, lbl_min: 'Sangat tidak mungkin', lbl_max: 'Sangat mungkin' },
      { id: 'perbaikan', tipe: 'paragraf', label: 'Apa yang paling perlu kami perbaiki?', wajib: true, logika: { gabung: 'dan', syarat: [{ q: 'nps', op: '<=', v: 6 }] } },
      { id: 'pujian', tipe: 'paragraf', label: 'Apa yang paling Anda sukai dari layanan kami?', logika: { gabung: 'dan', syarat: [{ q: 'nps', op: '>=', v: 9 }] } }
    ];
    return { id: 'fm_kia', project_id: pid, judul: 'Survei Pengalaman Pasien KIA', deskripsi: 'Survei singkat pengalaman pasien di layanan KIA. Pertanyaan menyesuaikan jawaban Anda.', tipe: 'custom', status: 'aktif', faskes_mode: 'satu', faskes_ids: ['fk_kia'], unit_wajib: true, unit_ids: [], mode_input: ['enumerator', 'responden', 'kiosk'], dashboard_publik: true, persetujuan: 'Saya bersedia mengisi survei ini secara sukarela.', populasi: 0, pertanyaan: q };
  }
  function contohKIA(form) {
    const out = [];
    for (let i = 0; i < 46; i++) {
      const ts = new Date(Date.now() - Math.random() * 40 * 864e5);
      const jk = Math.random() < 0.78 ? '2' : '1';
      const umur = jk === '2' ? 18 + Math.floor(Math.random() * 25) : 20 + Math.floor(Math.random() * 40);
      const hamil = Math.random() < 0.6 ? '1' : '0';
      const hp = new Date(ts.getTime() - (6 + Math.random() * 30) * 7 * 864e5).toISOString().slice(0, 10);
      const nps = Math.floor(Math.random() * 11);
      const raw = { umur, jk, hamil, hpht: hp, anc: String(1 + Math.floor(Math.random() * 4)), keluhan: [rnd(['1', '2', '3', '4', '5'])], kb: String(1 + Math.floor(Math.random() * 6)), puas: String(3 + Math.floor(Math.random() * 3)), nps: String(nps), perbaikan: 'Waktu tunggu di KIA', pujian: 'Bidan ramah', alasan_anc: 'Belum sempat' };
      const ctx = Core.buatKonteks({ faskes_id: 'fk_kia', unit_id: 'uk_1', mode: 'enumerator', ts: ts.toISOString() });
      const data = Core.bersihkan(form, raw, ctx);
      out.push({ id: 'rk_' + i, client_uuid: 'kia_' + i, ts: ts.toISOString(), form_id: form.id, periode_id: '', faskes_id: 'fk_kia', unit_id: rnd(['uk_1', 'uk_1', 'uk_2', 'uk_3']), mode: 'enumerator', petugas: 'enumerator@demo.id', status: 'baru', data });
    }
    return out;
  }

  function handle(req) {
    if (req.action === 'demoUsers') return load().users.filter(u => u.status === 'disetujui').map(u => ({ email: u.email, nama: u.nama, role: u.role }));
    load();
    return Server.handle(DB, req);
  }
  return { handle, reset, DB };
})();
