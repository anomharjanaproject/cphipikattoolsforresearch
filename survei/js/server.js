/**
 * server.js — Logika backend BERSAMA.
 * Dipakai oleh: Google Apps Script (Code.gs → salin file ini menjadi Server.gs)
 *               dan MODE DEMO (js/mock.js, penyimpanan localStorage).
 * File ini tidak boleh memakai objek browser maupun objek khusus Apps Script;
 * semua akses penyimpanan lewat "DB" (adapter) yang diberikan pemanggil.
 *
 * Adapter DB wajib menyediakan:
 *   rows(table)                  → array objek (kolom JSON sudah di-parse)
 *   upsert(table, obj, key)      → simpan/ubah sebagian kolom
 *   remove(table, key, val)
 *   resp: { list(form), append(form, rows), update(form, id, patch), remove(form, id), count(form) }
 *   hash(pw, salt), uuid(), now()  → ISO string
 *   token: { issue(email), verify(token) → email|null }
 *   cache: { get(k), put(k, v, detik), remove(k) }
 *   lock(fn)                     → menjalankan fn secara eksklusif
 *   saveMedia(data, form)        → data (gambar base64 → URL)
 *   newPeriodStore(period)       → id penyimpanan respons periode
 *   uploadPublic(dataUrl, name)  → {url}
 *   audit(email, aksi, detail)
 */
var Server = (function () {
  'use strict';
  var VERSI = '2.2';

  function T(v) { return v === true || v === 'TRUE' || v === 'true' || v === 1 || v === '1'; }
  function J(v, d) { if (v === '' || v === null || v === undefined) return d; if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch (e) { return d; } }
  function err(m, extra) { var e = new Error(m); if (extra) for (var k in extra) e[k] = extra[k]; throw e; }
  function lower(s) { return String(s || '').trim().toLowerCase(); }

  function publicUser(u) {
    if (!u) return null;
    var o = {}; for (var k in u) o[k] = u[k];
    delete o.pass_hash; delete o.salt;
    o.faskes_ids = J(o.faskes_ids, []);
    o.harus_ganti = T(o.harus_ganti);
    o.aktif = T(o.aktif);
    o.kuota = kuota(u);
    return o;
  }
  function kuota(u) {
    var p = Core.paket(u.paket || 'uji_coba');
    var kp = parseInt(u.kuota_proyek, 10);
    return { paket: u.paket || 'uji_coba', nama: p.nama, proyek: kp > 0 ? kp : p.proyek, fasilitas: p.fasilitas, respons: p.respons, mode: p.mode, berakhir: u.paket_berakhir || '' };
  }
  function cekPassword(pw) {
    pw = String(pw || '');
    if (pw.length < 8) err('Password minimal 8 karakter');
    if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) err('Password harus mengandung huruf dan angka');
  }
  function find(DB, t, k, v) { var r = DB.rows(t); for (var i = 0; i < r.length; i++) if (String(r[i][k]) === String(v)) return r[i]; return null; }

  /* ---------- Rem anti-spam (Apps Script tidak memberi IP klien → batas per kunci & per menit) ---------- */
  function rem(DB, kunci, maks, detik, pesan) {
    var slot = Math.floor(Date.parse(DB.now()) / (detik * 1000));
    var k = 'rl_' + kunci + '_' + slot, n = parseInt(DB.cache.get(k) || '0', 10);
    if (n >= maks) err(pesan || 'Terlalu banyak permintaan. Coba lagi beberapa saat lagi.');
    DB.cache.put(k, String(n + 1), detik + 5);
  }
  function batasTeks(r, kolom, maks) { kolom.forEach(function (k) { if (r[k] !== undefined && String(r[k]).length > maks) err('Isian ' + k + ' terlalu panjang'); }); }
  /* ---------- Cache hasil hitung: versi per form dinaikkan setiap data berubah ---------- */
  function versi(DB, fid) { return DB.cache.get('ver_' + fid) || '0'; }
  function naikVersi(DB, fid) { DB.cache.put('ver_' + fid, String(Date.parse(DB.now())) + Math.random().toString(36).slice(2, 5), 21600); }
  function cached(DB, key, detik, fn) {
    var c = DB.cache.get(key);
    if (c) { try { return JSON.parse(c); } catch (e) { } }
    var v = fn();
    try { var t = JSON.stringify(v); if (t.length < 95000) DB.cache.put(key, t, detik); } catch (e) { }
    return v;
  }
  function hitungRespons(DB, form) { return cached(DB, 'n_' + form.id + '_' + versi(DB, form.id), 1800, function () { return DB.resp.count(form); }); }
  function agregat(DB, form, filter, publik, rowsFilter) {
    var key = 'agg_' + form.id + '_' + versi(DB, form.id) + '_' + (publik ? 'p' : 'i') + '_' + (rowsFilter || '') + '_' + JSON.stringify(filter || {});
    return cached(DB, key, 600, function () {
      var rows = DB.resp.list(form);
      if (rowsFilter) { var ids = rowsFilter.split(','); rows = rows.filter(function (x) { return ids.indexOf(x.faskes_id) >= 0; }); }
      return Core.aggregate(form, rows, filter || {}, { publik: publik });
    });
  }

  /* ---------- Sesi ---------- */
  /* Token memuat 8 karakter awal salt: ganti/reset password → salt baru → semua sesi lama otomatis tidak berlaku */
  function terbitkan(DB, u) { return DB.token.issue(u.email + '|' + String(u.salt || '').slice(0, 8)); }
  function userFromToken(DB, token) {
    if (!token) return null;
    var isi = DB.token.verify(token);
    if (!isi) return null;
    var bag = String(isi).split('|'), email = bag[0];
    var ck = 'u_' + email, u = DB.cache.get(ck);
    if (u) u = JSON.parse(u);
    else { u = find(DB, 'users', 'email', email); if (u) DB.cache.put(ck, JSON.stringify(u), 120); }
    if (!u || !T(u.aktif) || (u.status && u.status !== 'disetujui')) return null;
    if (bag.length < 2 || bag[1] !== String(u.salt || '').slice(0, 8)) return null;
    return publicUser(u);
  }

  /* ---------- Proyek & keanggotaan ---------- */
  function proyek(DB, id) {
    var p = find(DB, 'projects', 'id', id);
    if (!p) err('Proyek tidak ditemukan');
    p.dashboard_publik = T(p.dashboard_publik); p.isi_publik = T(p.isi_publik); p.arsip = T(p.arsip);
    return p;
  }
  function peran(DB, user, pid) {
    if (!user) return null;
    if (user.role === 'superadmin') return 'pemilik';
    var p = find(DB, 'projects', 'id', pid);
    if (p && lower(p.pemilik) === user.email) return 'pemilik';
    var ms = DB.rows('members');
    for (var i = 0; i < ms.length; i++) if (ms[i].project_id === pid && lower(ms[i].email) === user.email) return ms[i].peran;
    return null;
  }
  function wajib(DB, user, pid, aksi) {
    var r = peran(DB, user, pid);
    if (!Core.bisa(r, aksi)) err('Anda tidak memiliki akses untuk tindakan ini di proyek ini');
    return r;
  }
  function paketProyek(DB, p) {
    var owner = find(DB, 'users', 'email', p.pemilik);
    var pk = JSON.parse(JSON.stringify(Core.paket(p.paket || (owner && owner.paket) || 'uji_coba')));
    pk.kedaluwarsa = !!(owner && owner.role !== 'superadmin' && owner.paket_berakhir && String(owner.paket_berakhir).slice(0, 10) < DB.now().slice(0, 10));
    return pk;
  }
  function getForm(DB, id) {
    var row = find(DB, 'forms', 'id', id);
    if (!row) err('Form tidak ditemukan');
    var f = DB.schema ? DB.schema(row) : J(row.schema, {});
    f.id = row.id; f.status = row.status; f.periode_id = row.periode_id; f.dashboard_publik = T(row.dashboard_publik); f.project_id = row.project_id;
    return f;
  }
  function canSeeFaskes(user, peranProyek, fid) {
    if (!user || peranProyek === 'pemilik' || user.role === 'superadmin') return true;
    var ids = user.faskes_ids || [];
    return !ids.length || ids.indexOf(fid) >= 0;
  }
  function settingsObj(DB) { var o = {}; DB.rows('settings').forEach(function (r) { o[r.key] = r.value; }); return o; }
  /* Kop laporan: pengaturan global ditimpa isian kop milik proyek */
  function kopProyek(DB, p) {
    var s = settingsObj(DB), k = J(p.kop, {});
    Object.keys(k).forEach(function (x) { if (k[x] !== '' && k[x] !== undefined && k[x] !== null) s[x] = k[x]; });
    return s;
  }
  function publicSettings(DB) {
    var s = settingsObj(DB);
    return { app_nama: s.app_nama, instansi: s.instansi, logo: s.logo, logo_ikon: s.logo_ikon, logo_mitra: s.logo_mitra, warna: s.warna, warna_2: s.warna_2, alamat: s.alamat, kota: s.kota, kontak_url: s.kontak_url || 'https://yayasan-pikat.org/', kontak_wa: s.kontak_wa || '0895-1990-2112' };
  }
  function pubKop(DB, p) { var s = publicSettings(DB), k = J(p.kop, {}); ['instansi', 'alamat', 'kota'].forEach(function (x) { if (k[x]) s[x] = k[x]; }); return s; }
  function ringkasProyek(DB, p, user) {
    var forms = DB.rows('forms').filter(function (f) { return f.project_id === p.id; });
    var n = 0;
    forms.forEach(function (f) { try { n += hitungRespons(DB, getForm(DB, f.id)); } catch (e) { } });
    var tasks = DB.rows('tasks').filter(function (t) { return t.project_id === p.id; });
    var mem = DB.rows('members').filter(function (m) { return m.project_id === p.id; });
    var nFk = DB.rows('faskes').filter(function (f) { return f.project_id === p.id; }).length;
    var nUn = DB.rows('units').filter(function (u) { return u.project_id === p.id; }).length;
    var target = 0, nAktif = 0;
    forms.forEach(function (f) { if (f.status !== 'aktif') return; nAktif++; try { target += Core.sampelKrejcie(getForm(DB, f.id).populasi); } catch (e) { } });
    /* Langkah otomatis: 0 siapkan → 1 kumpulkan (sudah ada tempat & kuesioner aktif) → 2 periksa (target sampel tercapai); tahap manual dipakai bila lebih jauh */
    var auto = (nFk && nAktif) ? ((target && n >= target) ? 2 : 1) : 0;
    var manual = Math.max(0, Core.TAHAP.map(function (t) { return t.id; }).indexOf(p.tahap || 'persiapan'));
    return {
      id: p.id, nama: p.nama, deskripsi: p.deskripsi, pemilik: p.pemilik, tahap: p.tahap || 'persiapan', warna: p.warna || '#0572b5',
      dashboard_publik: T(p.dashboard_publik), isi_publik: T(p.isi_publik), arsip: T(p.arsip), paket: p.paket, dibuat: p.dibuat, diubah: p.diubah, kop: J(p.kop, {}),
      peran: peran(DB, user, p.id), forms: forms.length, forms_aktif: forms.filter(function (f) { return f.status === 'aktif'; }).length, respons: n,
      anggota: mem.length + 1, tugas: tasks.length, tugas_selesai: tasks.filter(function (t) { return t.status === 'selesai'; }).length,
      tugas_saya: user ? tasks.filter(function (t) { return lower(t.pic) === user.email && t.status !== 'selesai'; }).length : 0,
      faskes: nFk, units: nUn, target: target, langkah: Math.max(auto, manual)
    };
  }

  /* ---------- Migrasi data versi lama (tanpa proyek) ---------- */
  function migrasi(DB, adminEmail) {
    if (DB.rows('projects').length) return { dilewati: true };
    var forms = DB.rows('forms'), fas = DB.rows('faskes');
    if (!forms.length && !fas.length) return { kosong: true };
    var pid = 'pj_' + DB.uuid().replace(/-/g, '').slice(0, 10);
    DB.upsert('projects', { id: pid, nama: 'Proyek Utama', deskripsi: 'Dipindahkan otomatis dari versi sebelumnya', pemilik: adminEmail, tahap: 'pengumpulan', warna: '#0572b5', dashboard_publik: true, isi_publik: true, paket: 'enterprise', arsip: false, dibuat: DB.now(), diubah: DB.now() }, 'id');
    ['faskes', 'units', 'forms', 'periods'].forEach(function (t) { DB.rows(t).forEach(function (r) { if (!r.project_id) { var o = {}; o[t === 'periods' || t === 'forms' || t === 'faskes' || t === 'units' ? 'id' : 'id'] = r.id; o.project_id = pid; DB.upsert(t, o, 'id'); } }); });
    var map = { koordinator: 'pemilik', datamanager: 'datamanager', enumerator: 'enumerator' };
    DB.rows('users').forEach(function (u) {
      if (map[u.role] && u.email !== adminEmail) {
        DB.upsert('members', { id: 'mb_' + DB.uuid().slice(0, 8), project_id: pid, email: u.email, peran: map[u.role], ditambah_oleh: 'migrasi', dibuat: DB.now() }, 'id');
        DB.upsert('users', { email: u.email, role: u.role === 'koordinator' ? 'koordinator' : 'pengguna', paket: u.role === 'koordinator' ? 'enterprise' : '' }, 'email');
      }
    });
    return { project_id: pid };
  }

  /* ================== AKSI ================== */
  var PUBLIK = { ping: 1, login: 1, register: 1, publicSettings: 1, publicProjects: 1, publicForm: 1, publicDashboard: 1, submit: 1, order: 1, inviteInfo: 1, paketList: 1 };

  var A = {
    ping: function (DB) { return { pong: true, versi: VERSI, time: DB.now() }; },
    publicSettings: function (DB) { return publicSettings(DB); },
    paketList: function () { return Core.PAKET; },

    /* ---------- Akun ---------- */
    register: function (DB, r) {
      if (r.website) err('Permintaan ditolak'); // honeypot: kolom tersembunyi yang hanya diisi bot
      batasTeks(r, ['nama', 'instansi', 'telepon'], 150); batasTeks(r, ['email'], 120);
      rem(DB, 'reg', 30, 3600, 'Pendaftaran sedang ramai. Coba lagi dalam beberapa menit.');
      var email = lower(r.email);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) err('Email tidak valid');
      if (!String(r.nama || '').trim()) err('Nama wajib diisi');
      cekPassword(r.password);
      var inv = r.invite ? find(DB, 'invites', 'token', r.invite) : null;
      if (r.invite && (!inv || T(inv.dipakai) || (inv.kedaluwarsa && inv.kedaluwarsa < DB.now()))) err('Tautan undangan tidak valid atau sudah kedaluwarsa');
      if (inv && inv.email && lower(inv.email) !== email) err('Undangan ini khusus untuk ' + inv.email);
      return DB.lock(function () {
        var ex = find(DB, 'users', 'email', email);
        if (ex && ex.status !== 'ditolak') err(ex.status === 'menunggu' ? 'Email ini sudah mendaftar dan menunggu persetujuan' : 'Email sudah terdaftar. Silakan masuk.');
        var salt = DB.uuid();
        var minta = Core.ROLE_DAFTAR.indexOf(r.role) >= 0 ? r.role : 'pengguna';
        var langsung = !!inv; // pendaftar lewat undangan langsung aktif sebagai anggota
        DB.upsert('users', {
          email: email, nama: String(r.nama).trim(), role: langsung ? 'pengguna' : (minta === 'koordinator' ? 'pengguna' : 'pengguna'), minta: minta,
          instansi: String(r.instansi || ''), telepon: String(r.telepon || ''), catatan: String(r.catatan || '').slice(0, 500),
          paket: minta === 'koordinator' ? (Core.PAKET[r.paket] ? r.paket : 'uji_coba') : '', kuota_proyek: '', paket_berakhir: '',
          faskes_ids: '[]', aktif: langsung, status: langsung ? 'disetujui' : 'menunggu', salt: salt, pass_hash: DB.hash(r.password, salt),
          harus_ganti: false, dibuat: DB.now(), disetujui_oleh: langsung ? 'undangan' : ''
        }, 'email');
        if (inv) gabung(DB, inv, email);
        DB.audit(email, 'daftar', minta + (inv ? ' via undangan' : ''));
        return { status: langsung ? 'disetujui' : 'menunggu', project_id: inv ? inv.project_id : '' };
      });
    },

    login: function (DB, r) {
      var email = lower(r.email), fk = 'fail_' + email;
      rem(DB, 'login', 300, 60);
      var fails = parseInt(DB.cache.get(fk) || '0', 10);
      if (fails >= 5) err('Terlalu banyak percobaan gagal. Coba lagi dalam 15 menit.');
      var u = find(DB, 'users', 'email', email);
      if (u && !u.pass_hash) err('Akun ini belum memiliki password. Super Admin: jalankan resetAdmin() di Apps Script.');
      if (!u || DB.hash(r.password || '', u.salt) !== u.pass_hash) { DB.cache.put(fk, String(fails + 1), 900); err('Email atau password salah'); }
      DB.cache.remove(fk);
      if (u.status === 'menunggu') err('Akun Anda masih menunggu persetujuan Super Admin');
      if (u.status === 'ditolak') err('Pendaftaran akun ini ditolak. Hubungi Super Admin.');
      if (!T(u.aktif)) err('Akun dinonaktifkan. Hubungi Super Admin.');
      var pu = publicUser(u);
      var hasil = { token: terbitkan(DB, u), user: pu, settings: publicSettings(DB) };
      if (r.invite) { try { hasil.joined = A.inviteAccept(DB, { token: r.invite }, pu); } catch (e) { hasil.inviteError = e.message; } }
      DB.audit(email, 'login', '');
      return hasil;
    },

    me: function (DB, r, user) { return { user: user, settings: publicSettings(DB) }; },

    gantiPassword: function (DB, r, user) {
      var u = find(DB, 'users', 'email', user.email);
      if (DB.hash(r.lama || '', u.salt) !== u.pass_hash) err('Password lama salah');
      cekPassword(r.baru);
      if (r.baru === r.lama) err('Password baru harus berbeda');
      var salt = DB.uuid();
      DB.upsert('users', { email: user.email, salt: salt, pass_hash: DB.hash(r.baru, salt), harus_ganti: false }, 'email');
      DB.cache.remove('u_' + user.email);
      return { ok: true, token: terbitkan(DB, { email: user.email, salt: salt }) }; // sesi di perangkat lain otomatis keluar
    },

    /* ---------- Super Admin: akun, paket, pesanan ---------- */
    users: function (DB, r, user) {
      if (user.role !== 'superadmin') err('Tidak diizinkan');
      return DB.rows('users').map(publicUser);
    },
    approveUser: function (DB, r, user) {
      if (user.role !== 'superadmin') err('Tidak diizinkan');
      var u = find(DB, 'users', 'email', r.email);
      if (!u) err('Pengguna tidak ditemukan');
      var row = { email: u.email, status: r.setuju ? 'disetujui' : 'ditolak', aktif: !!r.setuju, disetujui_oleh: user.email };
      if (r.setuju) {
        if (!Core.ROLES[r.role]) err('Peran tidak valid');
        row.role = r.role;
        if (r.role === 'koordinator') { row.paket = Core.PAKET[r.paket] ? r.paket : 'uji_coba'; row.kuota_proyek = r.kuota_proyek || ''; row.paket_berakhir = r.paket_berakhir || '';
          var hr = Core.paket(row.paket).hari; if (!row.paket_berakhir && hr) row.paket_berakhir = new Date(Date.parse(DB.now()) + hr * 864e5).toISOString().slice(0, 10); }
      }
      DB.upsert('users', row, 'email');
      DB.cache.remove('u_' + u.email);
      DB.audit(user.email, r.setuju ? 'setujui akun' : 'tolak akun', u.email);
      return { email: u.email, status: row.status };
    },
    userSave: function (DB, r, user) {
      if (user.role !== 'superadmin') err('Tidak diizinkan');
      var row = r.row || {};
      row.email = lower(row.email);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(row.email)) err('Email tidak valid');
      if (!Core.ROLES[row.role]) err('Peran tidak valid');
      var pw = row.password; delete row.password; delete row.pass_hash; delete row.salt; delete row.harus_ganti;
      if (!find(DB, 'users', 'email', row.email)) {
        cekPassword(pw);
        row.salt = DB.uuid(); row.pass_hash = DB.hash(pw, row.salt); row.harus_ganti = true;
        row.status = 'disetujui'; row.disetujui_oleh = user.email; row.dibuat = DB.now();
        if (row.aktif === undefined) row.aktif = true;
      } else if (row.aktif && find(DB, 'users', 'email', row.email).status === 'ditolak') row.status = 'disetujui';
      if (row.faskes_ids) row.faskes_ids = JSON.stringify(row.faskes_ids);
      DB.upsert('users', row, 'email');
      DB.cache.remove('u_' + row.email);
      return publicUser(find(DB, 'users', 'email', row.email));
    },
    userRemove: function (DB, r, user) {
      if (user.role !== 'superadmin') err('Tidak diizinkan');
      if (lower(r.email) === user.email) err('Tidak bisa menghapus akun sendiri');
      DB.remove('users', 'email', lower(r.email));
      DB.rows('members').filter(function (m) { return lower(m.email) === lower(r.email); }).forEach(function (m) { DB.remove('members', 'id', m.id); });
      return { ok: true };
    },
    resetPassword: function (DB, r, user) {
      if (user.role !== 'superadmin') err('Tidak diizinkan');
      cekPassword(r.password);
      var u = find(DB, 'users', 'email', r.email); if (!u) err('Pengguna tidak ditemukan');
      var salt = DB.uuid();
      DB.upsert('users', { email: u.email, salt: salt, pass_hash: DB.hash(r.password, salt), harus_ganti: true }, 'email');
      DB.cache.remove('u_' + u.email);
      return { ok: true };
    },
    order: function (DB, r) {
      if (r.website) err('Permintaan ditolak');
      batasTeks(r, ['nama', 'instansi', 'email', 'telepon'], 150);
      rem(DB, 'order', 20, 3600, 'Terlalu banyak pesanan masuk. Silakan hubungi kami langsung.');
      if (!String(r.nama || '').trim() || !String(r.telepon || r.email || '').trim()) err('Nama dan kontak (HP/email) wajib diisi');
      if (!Core.PAKET[r.paket]) err('Paket tidak dikenal');
      var o = { id: 'od_' + DB.uuid().slice(0, 8), nama: r.nama, instansi: r.instansi || '', email: lower(r.email), telepon: r.telepon || '', paket: r.paket, pesan: String(r.pesan || '').slice(0, 1000), status: 'baru', catatan_admin: '', dibuat: DB.now() };
      DB.upsert('orders', o, 'id');
      DB.audit(o.email || o.telepon, 'pesan paket', r.paket);
      return { id: o.id };
    },
    orders: function (DB, r, user) { if (user.role !== 'superadmin') err('Tidak diizinkan'); return DB.rows('orders').sort(function (a, b) { return a.dibuat < b.dibuat ? 1 : -1; }); },
    orderSave: function (DB, r, user) { if (user.role !== 'superadmin') err('Tidak diizinkan'); DB.upsert('orders', { id: r.id, status: r.status, catatan_admin: r.catatan_admin }, 'id'); return { ok: true }; },

    settings: function (DB, r, user) { if (user.role !== 'superadmin') err('Tidak diizinkan'); return settingsObj(DB); },
    saveSettings: function (DB, r, user) {
      if (user.role !== 'superadmin') err('Tidak diizinkan');
      Object.keys(r.values || {}).forEach(function (k) { DB.upsert('settings', { key: k, value: r.values[k] }, 'key'); });
      return settingsObj(DB);
    },
    uploadPublic: function (DB, r, user) {
      var ok = user.role === 'superadmin' || DB.rows('projects').some(function (p) { return peran(DB, user, p.id) === 'pemilik'; });
      if (!ok) err('Tidak diizinkan');
      return DB.uploadPublic(r.dataUrl, r.name || 'berkas');
    },

    /* ---------- Proyek ---------- */
    myProjects: function (DB, r, user) {
      var list = DB.rows('projects').filter(function (p) { return user.role === 'superadmin' || peran(DB, user, p.id); });
      return { versi: VERSI, projects: list.map(function (p) { return ringkasProyek(DB, p, user); }), kuota: kuota(find(DB, 'users', 'email', user.email) || {}), dimiliki: list.filter(function (p) { return lower(p.pemilik) === user.email && !T(p.arsip); }).length };
    },
    projectSave: function (DB, r, user) {
      var row = r.row || {};
      return DB.lock(function () {
        if (!row.id) {
          if (user.role !== 'koordinator' && user.role !== 'superadmin') err('Hanya akun Project Koordinator yang dapat membuat proyek');
          var k = kuota(find(DB, 'users', 'email', user.email) || {});
          var milik = DB.rows('projects').filter(function (p) { return lower(p.pemilik) === user.email && !T(p.arsip); }).length;
          if (user.role !== 'superadmin' && k.proyek > 0 && milik >= k.proyek) err('Kuota proyek paket ' + k.nama + ' sudah penuh (' + k.proyek + '). Hubungi admin untuk menambah kuota.');
          if (!String(row.nama || '').trim()) err('Nama proyek wajib diisi');
          var p = { id: 'pj_' + DB.uuid().replace(/-/g, '').slice(0, 10), nama: row.nama, deskripsi: row.deskripsi || '', pemilik: user.email, tahap: row.tahap || 'persiapan', warna: row.warna || '#0572b5', dashboard_publik: !!row.dashboard_publik, isi_publik: row.isi_publik !== false, paket: user.role === 'superadmin' ? (row.paket || 'enterprise') : k.paket, arsip: false, dibuat: DB.now(), diubah: DB.now(), kop: JSON.stringify(row.kop && Object.keys(row.kop).length ? row.kop : (user.instansi ? { instansi: user.instansi } : {})) };
          if (!Core.paket(p.paket).dashboard_publik) p.dashboard_publik = false;
          DB.upsert('projects', p, 'id');
          DB.audit(user.email, 'buat proyek', p.nama);
          return ringkasProyek(DB, p, user);
        }
        var cur = proyek(DB, row.id);
        var pr = peran(DB, user, row.id);
        var upd = { id: row.id, diubah: DB.now() };
        if (pr === 'pemilik') {
          ['nama', 'deskripsi', 'warna', 'tahap'].forEach(function (k) { if (row[k] !== undefined) upd[k] = row[k]; });
          if (row.kop !== undefined) { var KK = ['instansi', 'alamat', 'kota', 'telepon', 'email', 'website', 'kepala_dinas', 'nip_kepala_dinas', 'logo']; var kop = {}; KK.forEach(function (k) { if (row.kop[k]) kop[k] = String(row.kop[k]).slice(0, 300); }); upd.kop = JSON.stringify(kop); }
          if (row.dashboard_publik !== undefined) { if (row.dashboard_publik && !paketProyek(DB, cur).dashboard_publik && user.role !== 'superadmin') err('Dashboard publik tidak tersedia pada paket ' + paketProyek(DB, cur).nama); upd.dashboard_publik = !!row.dashboard_publik; }
          if (row.isi_publik !== undefined) upd.isi_publik = !!row.isi_publik;
          if (row.arsip !== undefined) upd.arsip = !!row.arsip;
          if (row.paket !== undefined && user.role === 'superadmin') upd.paket = row.paket;
        } else if (Core.bisa(pr, 'tugas') && row.tahap !== undefined) upd.tahap = row.tahap;
        else err('Tidak diizinkan mengubah proyek ini');
        DB.upsert('projects', upd, 'id');
        return ringkasProyek(DB, find(DB, 'projects', 'id', row.id), user);
      });
    },
    projectRemove: function (DB, r, user) {
      var p = proyek(DB, r.id);
      if (!(user.role === 'superadmin' || lower(p.pemilik) === user.email)) err('Hanya pemilik proyek yang dapat menghapus');
      var n = DB.rows('forms').filter(function (f) { return f.project_id === r.id; }).reduce(function (s, f) { return s + DB.resp.count(getForm(DB, f.id)); }, 0);
      if (n && !r.paksa) err('Proyek memiliki ' + n + ' respons. Arsipkan saja, atau centang hapus permanen.');
      ['forms', 'faskes', 'units', 'periods', 'tasks', 'members', 'invites'].forEach(function (t) {
        var key = t === 'invites' ? 'token' : 'id';
        DB.rows(t).filter(function (x) { return x.project_id === r.id; }).forEach(function (x) { DB.remove(t, key, x[key]); });
      });
      DB.remove('projects', 'id', r.id);
      DB.audit(user.email, 'hapus proyek', p.nama);
      return { ok: true };
    },

    /* Semua data kerja 1 proyek (dipakai saat sinkron / offline) */
    bootstrap: function (DB, r, user) {
      var pid = r.project_id;
      var pr = wajib(DB, user, pid, 'lihat');
      var p = proyek(DB, pid);
      var by = function (t) { return DB.rows(t).filter(function (x) { return x.project_id === pid; }); };
      var forms = by('forms').map(function (f) { return getForm(DB, f.id); });
      if (pr === 'enumerator') forms = forms.filter(function (f) { return f.status === 'aktif' && (f.mode_input || []).indexOf('enumerator') >= 0; });
      var ownerRow = find(DB, 'users', 'email', p.pemilik) || { email: p.pemilik, nama: p.pemilik };
      var members = [{ email: ownerRow.email, nama: ownerRow.nama || ownerRow.email, peran: 'pemilik', pemilik: true }].concat(by('members').map(function (m) {
        var u = find(DB, 'users', 'email', m.email) || {};
        return { id: m.id, email: m.email, nama: u.nama || m.email, peran: m.peran, terdaftar: !!u.email };
      }));
      var tasks = by('tasks');
      return {
        versi: VERSI, project: ringkasProyek(DB, p, user), myRole: pr, paket: paketProyek(DB, p),
        faskes: by('faskes').filter(function (f) { return canSeeFaskes(user, pr, f.id); }), units: by('units'), periods: by('periods'),
        forms: forms, settings: kopProyek(DB, p), members: members, tasks: tasks,
        invites: Core.bisa(pr, 'kelola') ? by('invites').filter(function (i) { return !T(i.dipakai); }) : []
      };
    },

    /* Simpan entitas di dalam proyek */
    save: function (DB, r, user) {
      var t = r.table, row = r.row || {};
      var OK = { faskes: 1, units: 1, forms: 1, periods: 1, tasks: 1 };
      if (!OK[t]) err('Tabel tidak dikenal');
      var pid = row.project_id || r.project_id;
      if (row.id) { var ex = find(DB, t, 'id', row.id); if (ex) pid = ex.project_id; }
      if (!pid) err('project_id wajib');
      var p = proyek(DB, pid), pk = paketProyek(DB, p);
      var pr = peran(DB, user, pid);
      row.project_id = pid;
      if (t === 'tasks') {
        if (!Core.bisa(pr, 'tugas')) {
          var cur = row.id && find(DB, 'tasks', 'id', row.id);
          if (!cur || lower(cur.pic) !== user.email || !Core.bisa(pr, 'lihat')) err('Anda hanya dapat memperbarui tugas milik Anda sendiri');
          row = { id: row.id, status: row.status, capaian: row.capaian, project_id: pid };
        }
        if (!row.id) { row.id = 'tk_' + DB.uuid().slice(0, 8); row.dibuat = DB.now(); row.dibuat_oleh = user.email; row.status = row.status || 'belum'; }
        DB.upsert('tasks', row, 'id');
        return find(DB, 'tasks', 'id', row.id);
      }
      if (!Core.bisa(pr, 'kelola')) err('Hanya Koordinator Proyek yang dapat mengubah ' + t);
      return DB.lock(function () {
        if (t === 'faskes' && !row.id && pk.fasilitas > 0 && user.role !== 'superadmin') {
          var n = DB.rows('faskes').filter(function (f) { return f.project_id === pid; }).length;
          if (n >= pk.fasilitas) err('Paket ' + pk.nama + ' hanya untuk ' + pk.fasilitas + ' fasilitas per proyek');
        }
        if (!row.id) row.id = Core.uid(t.slice(0, 2) + '_');
        if (t === 'forms') {
          var f = row.schema || row; f.id = row.id;
          if (user.role !== 'superadmin') f.mode_input = (f.mode_input || []).filter(function (m) { return pk.mode.indexOf(m) >= 0; });
          if (f.periode_id) { var per = find(DB, 'periods', 'id', f.periode_id); if (!per || per.project_id !== pid) f.periode_id = ''; }
          var out = { id: row.id, project_id: pid, judul: f.judul, status: f.status || 'draft', tipe: f.tipe || 'custom', periode_id: f.periode_id || '', dashboard_publik: f.dashboard_publik !== false, schema: DB.putSchema ? DB.putSchema(f) : f, dibuat_oleh: row.dibuat_oleh || user.email, diubah: DB.now() };
          DB.upsert('forms', out, 'id');
          DB.audit(user.email, 'simpan form', f.judul);
          return getForm(DB, row.id);
        }
        if (t === 'periods' && !row.spreadsheet_id) row.spreadsheet_id = DB.newPeriodStore(row);
        if (t === 'units') { var fk = find(DB, 'faskes', 'id', row.faskes_id); if (!fk || fk.project_id !== pid) err('Fasilitas tidak ditemukan di proyek ini'); }
        DB.upsert(t, row, 'id');
        return find(DB, t, 'id', row.id);
      });
    },
    remove: function (DB, r, user) {
      var t = r.table, OK = { faskes: 1, units: 1, forms: 1, periods: 1, tasks: 1 };
      if (!OK[t]) err('Tabel tidak dikenal');
      var ex = find(DB, t, 'id', r.id); if (!ex) return { removed: r.id };
      wajib(DB, user, ex.project_id, t === 'tasks' ? 'tugas' : 'kelola');
      DB.remove(t, 'id', r.id);
      if (t === 'faskes') DB.rows('units').filter(function (u) { return u.faskes_id === r.id; }).forEach(function (u) { DB.remove('units', 'id', u.id); });
      return { removed: r.id };
    },

    /* ---------- Anggota & undangan ---------- */
    memberSave: function (DB, r, user) {
      wajib(DB, user, r.project_id, 'kelola');
      if (!Core.PROJ_ROLES[r.peran] || r.peran === 'pemilik' && false) err('Peran tidak valid');
      var email = lower(r.email);
      var p = proyek(DB, r.project_id);
      if (email === lower(p.pemilik)) err('Pemilik proyek tidak perlu ditambahkan');
      var u = find(DB, 'users', 'email', email);
      if (!u) err('Akun ' + email + ' belum terdaftar. Gunakan tautan undangan agar ia bisa mendaftar dan langsung bergabung.', { perluUndangan: true });
      var ex = DB.rows('members').filter(function (m) { return m.project_id === r.project_id && lower(m.email) === email; })[0];
      DB.upsert('members', { id: ex ? ex.id : 'mb_' + DB.uuid().slice(0, 8), project_id: r.project_id, email: email, peran: r.peran, ditambah_oleh: user.email, dibuat: ex ? ex.dibuat : DB.now() }, 'id');
      if (r.faskes_ids) DB.upsert('users', { email: email, faskes_ids: JSON.stringify(r.faskes_ids) }, 'email');
      DB.cache.remove('u_' + email);
      return { ok: true };
    },
    memberRemove: function (DB, r, user) {
      var m = find(DB, 'members', 'id', r.id); if (!m) return { ok: true };
      var self = lower(m.email) === user.email;
      if (!self) wajib(DB, user, m.project_id, 'kelola');
      DB.remove('members', 'id', r.id);
      return { ok: true };
    },
    inviteCreate: function (DB, r, user) {
      wajib(DB, user, r.project_id, 'kelola');
      if (!Core.PROJ_ROLES[r.peran]) err('Peran tidak valid');
      var hari = Math.min(60, Math.max(1, parseInt(r.hari, 10) || 14));
      var exp = new Date(Date.parse(DB.now()) + hari * 864e5).toISOString();
      var inv = { token: DB.uuid().replace(/-/g, ''), project_id: r.project_id, peran: r.peran, email: lower(r.email), dibuat_oleh: user.email, kedaluwarsa: exp, dipakai: false, dibuat: DB.now() };
      DB.upsert('invites', inv, 'token');
      return inv;
    },
    inviteRevoke: function (DB, r, user) {
      var inv = find(DB, 'invites', 'token', r.token); if (!inv) return { ok: true };
      wajib(DB, user, inv.project_id, 'kelola');
      DB.remove('invites', 'token', r.token);
      return { ok: true };
    },
    inviteInfo: function (DB, r) {
      rem(DB, 'inv', 120, 60);
      var inv = find(DB, 'invites', 'token', r.token);
      if (!inv) err('Tautan undangan tidak ditemukan');
      if (T(inv.dipakai)) err('Tautan undangan ini sudah dipakai');
      if (inv.kedaluwarsa && inv.kedaluwarsa < DB.now()) err('Tautan undangan sudah kedaluwarsa');
      var p = proyek(DB, inv.project_id);
      var owner = find(DB, 'users', 'email', p.pemilik) || {};
      return { project: { id: p.id, nama: p.nama, deskripsi: p.deskripsi, warna: p.warna }, peran: inv.peran, email: inv.email, pengundang: owner.nama || p.pemilik, kedaluwarsa: inv.kedaluwarsa, settings: publicSettings(DB) };
    },
    inviteAccept: function (DB, r, user) {
      var inv = find(DB, 'invites', 'token', r.token);
      A.inviteInfo(DB, { token: r.token });
      if (inv.email && lower(inv.email) !== user.email) err('Undangan ini khusus untuk ' + inv.email);
      gabung(DB, inv, user.email);
      return { project_id: inv.project_id };
    },

    /* ---------- Publik ---------- */
    publicProjects: function (DB) {
      return DB.rows('projects').filter(function (p) { return !T(p.arsip) && (T(p.dashboard_publik) || T(p.isi_publik)); }).map(function (p) {
        var forms = DB.rows('forms').filter(function (f) { return f.project_id === p.id; }).map(function (f) { return getForm(DB, f.id); });
        var isi = T(p.isi_publik) ? forms.filter(function (f) { return f.status === 'aktif' && (f.mode_input || []).some(function (m) { return m !== 'enumerator'; }); }) : [];
        var dash = T(p.dashboard_publik) ? forms.filter(function (f) { return f.dashboard_publik !== false && f.status !== 'draft'; }) : [];
        return { id: p.id, nama: p.nama, deskripsi: p.deskripsi, warna: p.warna, tahap: p.tahap, isi: isi.map(function (f) { return { id: f.id, judul: f.judul }; }), dashboard: dash.map(function (f) { return { id: f.id, judul: f.judul }; }) };
      }).filter(function (p) { return p.isi.length || p.dashboard.length; });
    },
    publicForm: function (DB, r) {
      var f = getForm(DB, r.form_id);
      var p = proyek(DB, f.project_id);
      if (!p.isi_publik || p.arsip) err('Survei ini tidak dibuka untuk umum');
      if (f.status !== 'aktif') err('Survei belum dibuka atau sudah ditutup');
      if (!(f.mode_input || []).some(function (m) { return m !== 'enumerator'; })) err('Survei ini hanya diisi oleh petugas');
      var faskes = DB.rows('faskes').filter(function (x) { return x.project_id === p.id && x.aktif !== false && x.aktif !== 'FALSE'; });
      if (f.faskes_ids && f.faskes_ids.length) faskes = faskes.filter(function (x) { return f.faskes_ids.indexOf(x.id) >= 0; });
      var fids = faskes.map(function (x) { return x.id; });
      var units = DB.rows('units').filter(function (u) { return fids.indexOf(u.faskes_id) >= 0; });
      if (f.unit_ids && f.unit_ids.length) units = units.filter(function (u) { return f.unit_ids.indexOf(u.id) >= 0; });
      return { form: f, project: { id: p.id, nama: p.nama }, faskes: faskes.map(function (x) { return { id: x.id, nama: x.nama, jenis: x.jenis }; }), units: units.map(function (u) { return { id: u.id, faskes_id: u.faskes_id, nama: u.nama }; }), settings: pubKop(DB, p) };
    },
    publicDashboard: function (DB, r) {
      var form = getForm(DB, r.form_id);
      var p = proyek(DB, form.project_id);
      if (!p.dashboard_publik || form.dashboard_publik === false) err('Dashboard survei ini tidak dibuka untuk publik');
      var agg = agregat(DB, form, r.filter, true);
      var pub = JSON.parse(JSON.stringify(form));
      pub.pertanyaan = (pub.pertanyaan || []).filter(function (q) { return !q.pii; });
      delete pub.persetujuan;
      return {
        form: pub, project: { id: p.id, nama: p.nama }, agg: agg,
        faskes: DB.rows('faskes').filter(function (x) { return x.project_id === p.id; }).map(function (x) { return { id: x.id, nama: x.nama, jenis: x.jenis }; }),
        units: DB.rows('units').filter(function (u) { return u.project_id === p.id; }).map(function (u) { return { id: u.id, faskes_id: u.faskes_id, nama: u.nama }; }),
        settings: pubKop(DB, p)
      };
    },

    /* ---------- Respons ---------- */
    submit: function (DB, r, user) {
      var items = r.items || [], res = { ok: [], dupe: [], err: {} }, byForm = {};
      if (items.length > 200) err('Maksimal 200 data per kiriman');
      if (!user) {
        if (items.length > 3) err('Pengisian publik maksimal 3 data per kiriman');
        items.forEach(function (it) { rem(DB, 'pub_' + it.form_id, 120, 60, 'Survei sedang ramai, jawaban Anda disimpan dan akan dikirim ulang otomatis.'); });
      }
      items.forEach(function (it) {
        var sz = 0; try { sz = JSON.stringify(it.data || {}).length; } catch (e) { }
        if (sz > 3000000) res.err[it.client_uuid] = 'Ukuran data terlalu besar (maks. ±3 MB termasuk foto)';
      });
      items = items.filter(function (it) { return !res.err[it.client_uuid]; });
      items.forEach(function (it) { (byForm[it.form_id] = byForm[it.form_id] || []).push(it); });
      return DB.lock(function () {
        Object.keys(byForm).forEach(function (fid) {
          var form;
          try { form = getForm(DB, fid); } catch (e) { byForm[fid].forEach(function (it) { res.err[it.client_uuid] = e.message; }); return; }
          var p = proyek(DB, form.project_id), pk = paketProyek(DB, p);
          var pr = peran(DB, user, p.id);
          if (pk.kedaluwarsa) { byForm[fid].forEach(function (it) { res.err[it.client_uuid] = 'Masa berlaku paket ' + pk.nama + ' telah berakhir'; }); return; }
          var existing = {};
          DB.resp.list(form).forEach(function (x) { existing[x.client_uuid] = 1; });
          var total = Object.keys(existing).length;
          var rows = [];
          byForm[fid].forEach(function (it) {
            var id = it.client_uuid;
            if (existing[id]) { res.dupe.push(id); return; }
            if (pk.respons > 0 && total + rows.length >= pk.respons) { res.err[id] = 'Batas ' + pk.respons + ' respons paket ' + pk.nama + ' telah tercapai'; return; }
            var impor = it.mode === 'impor';
            if (impor) { if (!Core.bisa(pr, 'edit_data')) { res.err[id] = 'Impor hanya untuk Koordinator/Data Manager proyek'; return; } }
            else if (it.mode === 'enumerator') { if (!Core.bisa(pr, 'isi')) { res.err[id] = 'Perlu login sebagai petugas proyek ini'; return; } }
            else if (!p.isi_publik || form.status !== 'aktif' || (form.mode_input || []).indexOf(it.mode) < 0) { res.err[id] = 'Survei tidak menerima mode ' + it.mode; return; }
            if (form.faskes_ids && form.faskes_ids.length && form.faskes_ids.indexOf(it.faskes_id) < 0) { res.err[id] = 'Fasilitas tidak termasuk survei ini'; return; }
            if (form.unit_wajib && !it.unit_id && !impor) { res.err[id] = 'Unit layanan wajib dipilih'; return; }
            var ctx = Core.buatKonteks({ faskes_id: it.faskes_id, unit_id: it.unit_id, mode: it.mode, ts: it.ts });
            var data = Core.bersihkan(form, it.data || {}, ctx);
            var errs = Core.validate(form, data, { abaikanWajib: impor, ctx: ctx });
            if (Object.keys(errs).length) { res.err[id] = 'Validasi: ' + Object.keys(errs).join(', '); return; }
            var akhir = Core.alur(form, data, ctx).ended;
            data = DB.saveMedia(data, form);
            rows.push({ id: Core.uid('r_'), client_uuid: id, ts: it.ts || DB.now(), form_id: fid, periode_id: form.periode_id || '', faskes_id: it.faskes_id || '', unit_id: it.unit_id || '', mode: it.mode, petugas: user ? user.email : '', status: akhir ? (akhir.status || 'tidak_memenuhi') : (impor ? 'valid' : 'baru'), data: data });
            existing[id] = 1;
            res.ok.push(id);
          });
          if (rows.length) { DB.resp.append(form, rows); naikVersi(DB, fid); }
        });
        return res;
      });
    },
    responses: function (DB, r, user) {
      var form = getForm(DB, r.form_id);
      var pr = wajib(DB, user, form.project_id, 'data');
      var f = r.filter || {};
      var rows = DB.resp.list(form).filter(function (x) {
        var d = String(x.ts).slice(0, 10);
        if (f.dari && d < f.dari) return false;
        if (f.sampai && d > f.sampai) return false;
        if (f.faskes_id && x.faskes_id !== f.faskes_id) return false;
        if (f.unit_id && x.unit_id !== f.unit_id) return false;
        if (f.status && x.status !== f.status) return false;
        return canSeeFaskes(user, pr, x.faskes_id);
      });
      return rows;
    },
    updateResponse: function (DB, r, user) {
      var form = getForm(DB, r.form_id);
      wajib(DB, user, form.project_id, 'edit_data');
      var patch = {};
      if (r.status) patch.status = r.status;
      if (r.data) patch.data = r.data;
      DB.resp.update(form, r.id, patch); naikVersi(DB, form.id);
      DB.audit(user.email, 'ubah respons', r.id);
      return { id: r.id };
    },
    deleteResponse: function (DB, r, user) {
      var form = getForm(DB, r.form_id);
      wajib(DB, user, form.project_id, 'edit_data');
      DB.resp.remove(form, r.id); naikVersi(DB, form.id);
      DB.audit(user.email, 'hapus respons', r.id);
      return { removed: r.id };
    },
    aggregate: function (DB, r, user) {
      var form = getForm(DB, r.form_id);
      var pr = wajib(DB, user, form.project_id, 'agregat');
      var batas = (pr === 'pemilik' || !(user.faskes_ids || []).length) ? '' : user.faskes_ids.join(',');
      return agregat(DB, form, r.filter, pr === 'pengamat', batas);
    }
  };

  function gabung(DB, inv, email) {
    var p = find(DB, 'projects', 'id', inv.project_id);
    if (!p) err('Proyek undangan sudah tidak ada');
    if (lower(p.pemilik) !== email) {
      var ex = DB.rows('members').filter(function (m) { return m.project_id === inv.project_id && lower(m.email) === email; })[0];
      DB.upsert('members', { id: ex ? ex.id : 'mb_' + DB.uuid().slice(0, 8), project_id: inv.project_id, email: email, peran: inv.peran, ditambah_oleh: 'undangan:' + inv.dibuat_oleh, dibuat: DB.now() }, 'id');
    }
    if (inv.email) DB.upsert('invites', { token: inv.token, dipakai: true }, 'token');
    DB.cache.remove('u_' + email);
  }

  function handle(DB, req) {
    var fn = A[req.action];
    if (!fn) err('Aksi tidak dikenal: ' + req.action);
    var user = userFromToken(DB, req.token);
    if (!PUBLIK[req.action] && !user) err('Sesi berakhir, silakan masuk ulang', { auth: false });
    return fn(DB, req, user);
  }

  return { handle: handle, migrasi: migrasi, publicUser: publicUser, actions: A };
})();

if (typeof module !== 'undefined') module.exports = Server;
