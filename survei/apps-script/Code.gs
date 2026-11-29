/**
 * Survey Master by PUI-PT CPHI Universitas Udayana — Backend Google Apps Script
 * ------------------------------------------------------------
 * File proyek Apps Script (3 file):
 *   Code.gs    -> file ini (adapter Google Sheets/Drive)
 *   Core.gs    -> salin isi js/core.js   (IKM, skip logic, validasi, paket)
 *   Server.gs  -> salin isi js/server.js (seluruh aksi API: proyek, anggota, tugas, respons)
 *
 * Langkah singkat (lihat README.md untuk detail):
 *   1. Isi ADMIN_EMAIL & ADMIN_PASSWORD_AWAL di bawah (akun Super Admin pertama).
 *   2. Jalankan fungsi setup() sekali dari editor (izinkan akses).
 *   3. Deploy > New deployment > Web app
 *        Execute as: Me   |   Who has access: Anyone
 *   4. Salin URL Web App ke js/config.js (API_URL).
 *   5. Masuk dengan akun Super Admin -> Anda akan diminta mengganti password.
 *
 * Akun petugas: setiap orang mendaftar sendiri (email + password) di aplikasi,
 * lalu Super Admin menyetujui/menolak di menu Pengguna.
 */

const ADMIN_EMAIL = '';                     // kosongkan = memakai email akun Google yang menjalankan setup()
const ADMIN_PASSWORD_AWAL = 'GantiSegera#2026'; // WAJIB diganti saat login pertama
const TOKEN_DAYS = 14;            // masa berlaku sesi (hari) — mendukung mode offline enumerator
const PROPS = PropertiesService.getScriptProperties();

/* ===================== SETUP ===================== */
function cekVersiCore_() {
  if (typeof Core === 'undefined') throw new Error('File Core.gs belum ada. Salin isi js/core.js ke file Core.gs.');
  if (!Core.TABLES.projects || !Core.alur)
    throw new Error('Core.gs masih versi lama. Salin ulang isi js/core.js terbaru ke Core.gs, lalu jalankan setup() lagi.');
  if (typeof Server === 'undefined') throw new Error('File Server.gs belum ada. Buat file Server.gs lalu salin isi js/server.js.');
}

function setup() {
  cekVersiCore_();
  let folderId = PROPS.getProperty('FOLDER_ID');
  let folder = folderId ? DriveApp.getFolderById(folderId) : DriveApp.createFolder('SKM Kesehatan - Data');
  PROPS.setProperty('FOLDER_ID', folder.getId());

  let masterId = PROPS.getProperty('MASTER_ID');
  let ss;
  if (masterId) ss = SpreadsheetApp.openById(masterId);
  else {
    ss = SpreadsheetApp.create('SKM Kesehatan - Master');
    DriveApp.getFileById(ss.getId()).moveTo(folder);
    PROPS.setProperty('MASTER_ID', ss.getId());
  }
  Object.keys(Core.TABLES).forEach(t => ensureSheet_(ss, t, Core.TABLES[t]));
  ensureSheet_(ss, 'audit', ['ts', 'email', 'aksi', 'detail']);
  const def = ss.getSheetByName('Sheet1'); if (def && ss.getSheets().length > 1) ss.deleteSheet(def);

  if (!PROPS.getProperty('SECRET')) PROPS.setProperty('SECRET', Utilities.getUuid() + Utilities.getUuid());

  const me = String(ADMIN_EMAIL || Session.getEffectiveUser().getEmail()).trim().toLowerCase();
  const ex = findRow_('users', 'email', me);
  if (!ex || !ex.pass_hash) {
    const salt = Utilities.getUuid();
    upsert_('users', {
      email: me, nama: (ex && ex.nama) || 'Super Admin', role: 'superadmin', faskes_ids: '[]', aktif: true, status: 'disetujui',
      dibuat: (ex && ex.dibuat) || new Date().toISOString(), salt: salt, pass_hash: hashPw_(ADMIN_PASSWORD_AWAL, salt), harus_ganti: true, disetujui_oleh: 'setup'
    }, 'email');
  }
  const defaults = {
    app_nama: 'Survey Master by PUI-PT CPHI Universitas Udayana', instansi: 'Dinas Kesehatan Kabupaten/Kota', alamat: 'Jl. ...', kota: 'Kota',
    telepon: '', email: '', website: '', logo: 'icons/logo.png', logo_ikon: 'icons/logo-icon.png', logo_mitra: 'icons/logo-mitra.png', warna: '#0572b5', warna_2: '#00b8e4', kepala_dinas: '', nip_kepala_dinas: '', kontak_url: 'https://yayasan-pikat.org/', kontak_wa: '0895-1990-2112'
  };
  Object.keys(defaults).forEach(k => { if (!findRow_('settings', 'key', k)) upsert_('settings', { key: k, value: defaults[k] }, 'key'); });
  const nm = findRow_('settings', 'key', 'app_nama');
  if (nm && nm.value === 'SKM Sehat') upsert_('settings', { key: 'app_nama', value: defaults.app_nama }, 'key'); // migrasi nama lama
  const mg = Server.migrasi(DBA, me);
  if (mg.project_id) Logger.log('Data versi lama dipindahkan ke proyek "Proyek Utama" (' + mg.project_id + ').');
  Logger.log('Setup selesai. Master: ' + ss.getUrl());
  if (ex && ex.pass_hash) Logger.log('Akun ' + me + ' sudah punya password; tidak diubah. Jalankan resetAdmin() bila lupa password.');
  else Logger.log('Super Admin: ' + me + ' | password awal: ' + ADMIN_PASSWORD_AWAL + ' (wajib diganti saat login pertama)');
}

/**
 * Atur ulang akun Super Admin: aktifkan, set password = ADMIN_PASSWORD_AWAL, buka kunci percobaan gagal.
 * Jalankan dari editor bila tidak bisa masuk.
 */
function resetAdmin() {
  cekVersiCore_();
  if (!PROPS.getProperty('MASTER_ID')) throw new Error('Jalankan setup() terlebih dahulu');
  const me = String(ADMIN_EMAIL || Session.getEffectiveUser().getEmail()).trim().toLowerCase();
  const ex = findRow_('users', 'email', me);
  const salt = Utilities.getUuid();
  upsert_('users', {
    email: me, nama: (ex && ex.nama) || 'Super Admin', role: 'superadmin', faskes_ids: (ex && ex.faskes_ids) || '[]', aktif: true, status: 'disetujui',
    dibuat: (ex && ex.dibuat) || new Date().toISOString(), salt: salt, pass_hash: hashPw_(ADMIN_PASSWORD_AWAL, salt), harus_ganti: true, disetujui_oleh: 'resetAdmin'
  }, 'email');
  CacheService.getScriptCache().removeAll(['fail_' + me, 'u_' + me]);
  Logger.log('Akun Super Admin diatur ulang: ' + me + ' | password: ' + ADMIN_PASSWORD_AWAL);
  cekAkun();
}

/**
 * DEMO: buat proyek "SKM Puskesmas Kota Maju" (milik Super Admin) + fasilitas + 8 unit + periode + form standar.
 * Setelah itu impor Data_Dummy_SKM_Puskesmas_Kota_Maju_534.xlsx lewat menu Impor Data di dalam proyek.
 */
function siapkanDemoKotaMaju() {
  cekVersiCore_();
  const me = String(ADMIN_EMAIL || Session.getEffectiveUser().getEmail()).trim().toLowerCase();
  const now = new Date().toISOString();
  let pj = readTable_('projects').filter(p => p.nama === 'SKM Puskesmas Kota Maju — Semester II 2026')[0];
  if (!pj) {
    pj = { id: 'pj_' + Utilities.getUuid().replace(/-/g, '').slice(0, 10), nama: 'SKM Puskesmas Kota Maju — Semester II 2026', deskripsi: 'Proyek demo instrumen standar PermenPAN-RB 14/2017', pemilik: me, tahap: 'pengumpulan', warna: '#0572b5', dashboard_publik: true, isi_publik: true, paket: 'enterprise', arsip: false, dibuat: now, diubah: now };
    upsert_('projects', pj, 'id');
  }
  let fk = readTable_('faskes').filter(f => f.nama === 'Puskesmas Kota Maju' && f.project_id === pj.id)[0];
  if (!fk) {
    fk = { id: Core.uid('fa_'), project_id: pj.id, kode: 'PKM-KM01', nama: 'Puskesmas Kota Maju', jenis: 'Puskesmas', alamat: 'Jl. Merdeka No. 10, Kota Maju', telepon: '', kepala: 'dr. Kepala Puskesmas Kota Maju', nip_kepala: '', logo: '', aktif: true };
    upsert_('faskes', fk, 'id');
  }
  const ada = readTable_('units').filter(u => u.faskes_id === fk.id).map(u => u.nama);
  ['Pendaftaran', 'Poli Umum', 'Poli KIA/KB', 'Poli Gigi', 'Poli Lansia', 'Laboratorium', 'Farmasi', 'UGD'].forEach(n => {
    if (ada.indexOf(n) < 0) upsert_('units', { id: Core.uid('un_'), project_id: pj.id, faskes_id: fk.id, nama: n, aktif: true }, 'id');
  });
  let pr = readTable_('periods').filter(p => p.nama === 'Semester II 2026' && p.project_id === pj.id)[0];
  if (!pr) {
    pr = { id: Core.uid('pe_'), project_id: pj.id, nama: 'Semester II 2026', mulai: '2026-07-01', selesai: '2026-12-31', aktif: true };
    pr.spreadsheet_id = DBA.newPeriodStore(pr);
    upsert_('periods', pr, 'id');
  }
  let form = readTable_('forms').filter(f => f.project_id === pj.id)[0];
  if (!form) {
    const f = Core.templateStandar();
    f.id = Core.uid('fo_'); f.judul = 'SKM Puskesmas Kota Maju — Semester II 2026'; f.status = 'aktif'; f.periode_id = pr.id; f.project_id = pj.id;
    f.dashboard_publik = true; f.faskes_mode = 'satu'; f.faskes_ids = [fk.id]; f.populasi = 18500;
    upsert_('forms', { id: f.id, project_id: pj.id, judul: f.judul, status: 'aktif', tipe: 'standar', periode_id: pr.id, dashboard_publik: true, schema: putSchema_(f), dibuat_oleh: 'demo', diubah: now }, 'id');
    form = f;
  }
  Logger.log('Siap. Proyek: ' + pj.nama + ' | Form: ' + form.judul + ' (' + form.id + ')');
  Logger.log('Langkah berikut: masuk aplikasi > buka proyek > Impor Data > unggah Data_Dummy_SKM_Puskesmas_Kota_Maju_534.xlsx');
}

/** Pindahkan data versi lama (sebelum ada fitur proyek) ke "Proyek Utama". Aman dijalankan berulang. */
function migrasiKeProyek() {
  cekVersiCore_();
  const me = String(ADMIN_EMAIL || Session.getEffectiveUser().getEmail()).trim().toLowerCase();
  Logger.log(JSON.stringify(Server.migrasi(DBA, me)));
}

/** Diagnosis: tampilkan kondisi akun & uji password di Log eksekusi */
function cekAkun() {
  cekVersiCore_();
  const me = String(ADMIN_EMAIL || Session.getEffectiveUser().getEmail()).trim().toLowerCase();
  const sh = master_().getSheetByName('users');
  Logger.log('Header sheet users: ' + sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].join(', '));
  Logger.log('Semua email terdaftar: ' + readTable_('users').map(u => u.email + ' [' + (u.role || '-') + ', status=' + (u.status || '-') + ', aktif=' + u.aktif + ']').join(' | '));
  const u = findRow_('users', 'email', me);
  if (!u) { Logger.log('❌ Email ' + me + ' TIDAK ada di sheet users.'); return; }
  Logger.log('Akun ' + me + ': role=' + u.role + ', status=' + u.status + ', aktif=' + u.aktif + ', punya password=' + !!u.pass_hash);
  Logger.log(u.pass_hash && hashPw_(ADMIN_PASSWORD_AWAL, u.salt) === u.pass_hash
    ? '✅ Password "' + ADMIN_PASSWORD_AWAL + '" COCOK — login seharusnya berhasil.'
    : '❌ Password "' + ADMIN_PASSWORD_AWAL + '" TIDAK cocok (password sudah diganti atau setup dijalankan dengan password lain). Jalankan resetAdmin().');
  Logger.log('Kunci percobaan gagal: ' + (CacheService.getScriptCache().get('fail_' + me) || 0) + ' kali (terkunci jika ≥ 5).');
}

function ensureSheet_(ss, name, cols) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    sh.appendRow(cols);
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, cols.length).setFontWeight('bold').setBackground('#e6f4f1');
  } else {
    // migrasi: tambahkan kolom baru yang belum ada di header
    const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    if (cols.some((c, i) => head[i] !== c)) sh.getRange(1, 1, 1, cols.length).setValues([cols]).setFontWeight('bold').setBackground('#e6f4f1');
  }
  return sh;
}

/* ===================== HTTP ===================== */
function doGet(e) {
  const p = e.parameter || {};
  if (!p.action) return json_({ ok: true, app: 'Survey Master API', versi: 2, time: new Date().toISOString() });
  return handle_(p);
}
function doPost(e) {
  let body = {};
  try { body = JSON.parse(e.postData.contents || '{}'); } catch (err) { return json_({ ok: false, error: 'JSON tidak valid' }); }
  return handle_(body);
}
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function handle_(req) {
  _memo = {};
  try {
    return json_({ ok: true, data: Server.handle(DBA, req) });
  } catch (err) {
    const o = { ok: false, error: String(err.message || err) };
    if (err.auth === false) o.auth = false;
    if (err.perluUndangan) o.perluUndangan = true;
    return json_(o);
  }
}

/* ===================== AUTH ===================== */
function b64u_(s) { return Utilities.base64EncodeWebSafe(s).replace(/=+$/, ''); }
function sign_(payload) { return b64u_(Utilities.computeHmacSha256Signature(payload, PROPS.getProperty('SECRET'))); }
function issueToken_(email) {
  const payload = b64u_(JSON.stringify({ e: email, x: Date.now() + TOKEN_DAYS * 864e5 }));
  return payload + '.' + sign_(payload);
}
function verifyToken_(token) {
  const parts = String(token).split('.');
  if (parts.length !== 2 || sign_(parts[0]) !== parts[1]) return null;
  let p;
  try { p = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(parts[0] + '==='.slice((parts[0].length + 3) % 4))).getDataAsString()); }
  catch (e) { return null; }
  if (!p.x || p.x < Date.now()) return null;
  return p.e;
}
/* Hash password: SHA-256 berulang + salt per pengguna + pepper rahasia (Script Properties) */
function hashPw_(pw, salt) {
  let h = salt + '|' + pw + '|' + PROPS.getProperty('SECRET');
  for (let i = 0; i < 400; i++) {
    h = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, h + i, Utilities.Charset.UTF_8)
      .map(b => ('0' + (b & 255).toString(16)).slice(-2)).join('');
  }
  return h;
}
function parseJ_(v, d) { if (v === '' || v === null || v === undefined) return d; if (typeof v !== 'string') return v; try { return JSON.parse(v); } catch (e) { return d; } }

/* ===================== TABEL (dengan memo per-permintaan) ===================== */
let _memo = {};
let _ss = null;
function master_() { return _ss || (_ss = SpreadsheetApp.openById(PROPS.getProperty('MASTER_ID'))); }
function readTable_(name) {
  if (_memo[name]) return JSON.parse(JSON.stringify(_memo[name]));
  const sh = master_().getSheetByName(name);
  if (!sh) return [];
  const vals = sh.getDataRange().getValues();
  const head = vals.shift();
  const out = vals.filter(r => r.join('') !== '').map(r => {
    const o = {};
    head.forEach((h, i) => { if (h) o[h] = r[i] instanceof Date ? r[i].toISOString() : r[i]; });
    return o;
  });
  _memo[name] = out;
  return JSON.parse(JSON.stringify(out));
}
function findRow_(name, key, val) { return readTable_(name).filter(r => String(r[key]) === String(val))[0] || null; }
function upsert_(name, obj, key) {
  key = key || 'id';
  delete _memo[name];
  const sh = master_().getSheetByName(name);
  const cols = Core.TABLES[name];
  const vals = sh.getDataRange().getValues();
  const ki = vals[0].indexOf(key);
  const row = cols.map(c => {
    let v = obj[c];
    if (v === undefined) v = '';
    if (typeof v === 'object' && v !== null) v = JSON.stringify(v);
    if (typeof v === 'string' && /^[=+\-@]/.test(v) && c !== 'schema') v = "'" + v; // cegah injeksi rumus
    return v;
  });
  for (let i = 1; i < vals.length; i++) {
    if (String(vals[i][ki]) === String(obj[key])) {
      cols.forEach((c, j) => { if (obj[c] === undefined) row[j] = vals[i][j]; });
      sh.getRange(i + 1, 1, 1, cols.length).setValues([row]);
      return obj;
    }
  }
  sh.appendRow(row);
  return obj;
}
function removeRow_(name, key, val) {
  delete _memo[name];
  const sh = master_().getSheetByName(name);
  const vals = sh.getDataRange().getValues();
  const ki = vals[0].indexOf(key);
  for (let i = vals.length - 1; i >= 1; i--) if (String(vals[i][ki]) === String(val)) sh.deleteRow(i + 1);
}

/* Skema form bisa melebihi batas 50.000 karakter/sel -> simpan di Drive */
function putSchema_(form) {
  const s = JSON.stringify(form);
  if (s.length < 45000) return s;
  const folder = DriveApp.getFolderById(PROPS.getProperty('FOLDER_ID'));
  const name = 'schema_' + form.id + '.json';
  const it = folder.getFilesByName(name);
  if (it.hasNext()) { const f = it.next(); f.setContent(s); return 'drive:' + f.getId(); }
  return 'drive:' + folder.createFile(name, s, MimeType.PLAIN_TEXT).getId();
}
function getSchema_(row) {
  let s = row.schema;
  if (typeof s === 'string' && s.indexOf('drive:') === 0) s = DriveApp.getFileById(s.slice(6)).getBlob().getDataAsString();
  return parseJ_(s, {});
}

/* ===================== RESPONS (dipecah per periode) ===================== */
function respSheet_(form) {
  let ss = master_();
  if (form.periode_id) {
    const p = findRow_('periods', 'id', form.periode_id);
    if (p && p.spreadsheet_id) ss = SpreadsheetApp.openById(p.spreadsheet_id);
  }
  const name = 'R_' + form.id;
  let sh = ss.getSheetByName(name);
  const qcols = (form.pertanyaan || []).filter(q => !Core.NON_INPUT[q.tipe]).map(q => q.id);
  if (!sh) {
    sh = ss.insertSheet(name);
    sh.appendRow(Core.RESP_COLS.concat(qcols));
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, Core.RESP_COLS.length + qcols.length).setFontWeight('bold').setBackground('#e6f4f1');
  } else {
    const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    const add = qcols.filter(c => head.indexOf(c) < 0);
    if (add.length) sh.getRange(1, head.length + 1, 1, add.length).setValues([add]).setFontWeight('bold');
  }
  return sh;
}
function flatVal_(v) {
  if (v === undefined || v === null) return '';
  if (Array.isArray(v)) return v.join(', ');
  if (typeof v === 'object') return JSON.stringify(v);
  return v;
}
const RESP = {
  list(form) {
    const k = 'R_' + form.id;
    if (_memo[k]) return JSON.parse(JSON.stringify(_memo[k]));
    const sh = respSheet_(form);
    const vals = sh.getDataRange().getValues();
    const head = vals.shift();
    const n = Core.RESP_COLS.length;
    const out = vals.filter(r => r[0] !== '').map(r => {
      const o = {};
      for (let j = 0; j < n; j++) o[head[j]] = r[j] instanceof Date ? r[j].toISOString() : r[j];
      o.data = parseJ_(o.data, {});
      return o;
    });
    _memo[k] = out;
    return JSON.parse(JSON.stringify(out));
  },
  count(form) { const sh = respSheet_(form); return Math.max(0, sh.getLastRow() - 1); },
  append(form, rows) {
    delete _memo['R_' + form.id];
    const sh = respSheet_(form);
    const head = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0];
    const vals = rows.map(r => head.map(h => {
      if (h === 'data') return JSON.stringify(r.data || {});
      if (Core.RESP_COLS.indexOf(h) >= 0) return r[h] === undefined ? '' : r[h];
      let v = flatVal_((r.data || {})[h]);
      if (typeof v === 'string' && /^[=+\-@]/.test(v)) v = "'" + v;
      return v;
    }));
    sh.getRange(sh.getLastRow() + 1, 1, vals.length, head.length).setValues(vals);
  },
  _find(form, id) {
    const sh = respSheet_(form);
    const ids = sh.getRange(1, 1, sh.getLastRow(), 1).getValues();
    for (let i = 1; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return { sh, row: i + 1 };
    throw new Error('Respons tidak ditemukan');
  },
  update(form, id, patch) {
    delete _memo['R_' + form.id];
    const f = RESP._find(form, id);
    const head = f.sh.getRange(1, 1, 1, f.sh.getLastColumn()).getValues()[0];
    const cur = f.sh.getRange(f.row, 1, 1, head.length).getValues()[0];
    if (patch.status) cur[head.indexOf('status')] = patch.status;
    if (patch.data) {
      cur[head.indexOf('data')] = JSON.stringify(patch.data);
      head.forEach((h, j) => { if (Core.RESP_COLS.indexOf(h) < 0) cur[j] = flatVal_(patch.data[h]); });
    }
    f.sh.getRange(f.row, 1, 1, head.length).setValues([cur]);
  },
  remove(form, id) { delete _memo['R_' + form.id]; const f = RESP._find(form, id); f.sh.deleteRow(f.row); }
};

/* Simpan gambar (foto/tanda tangan) ke Drive, ganti nilainya dengan URL */
function saveMedia_(data, form) {
  let folder = null;
  Object.keys(data).forEach(k => {
    const v = data[k];
    if (typeof v === 'string' && v.indexOf('data:image/') === 0) {
      if (!folder) {
        const root = DriveApp.getFolderById(PROPS.getProperty('FOLDER_ID'));
        const it = root.getFoldersByName('Lampiran');
        folder = it.hasNext() ? it.next() : root.createFolder('Lampiran');
      }
      const m = v.match(/^data:(image\/\w+);base64,(.*)$/);
      if (!m) return;
      const blob = Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], form.id + '_' + k + '_' + Date.now() + '.' + m[1].split('/')[1]);
      data[k] = folder.createFile(blob).getUrl();
    }
  });
  return data;
}

/* ===================== ADAPTER untuk Server.gs ===================== */
const DBA = {
  rows: t => readTable_(t).map(r => { if (t === 'users') r.faskes_ids = parseJ_(r.faskes_ids, []); return r; }),
  upsert: upsert_,
  remove: removeRow_,
  schema: row => getSchema_(row),
  putSchema: f => putSchema_(f),
  resp: RESP,
  hash: hashPw_,
  uuid: () => Utilities.getUuid(),
  now: () => new Date().toISOString(),
  token: { issue: issueToken_, verify: verifyToken_ },
  cache: {
    get: k => CacheService.getScriptCache().get(k),
    put: (k, v, s) => CacheService.getScriptCache().put(k, v, s),
    remove: k => CacheService.getScriptCache().remove(k)
  },
  lock(fn) {
    const l = LockService.getScriptLock();
    l.waitLock(30000);
    try { _memo = {}; return fn(); } finally { l.releaseLock(); }
  },
  saveMedia: saveMedia_,
  newPeriodStore(p) {
    const ss = SpreadsheetApp.create('SKM Respons - ' + (p.nama || p.id));
    DriveApp.getFileById(ss.getId()).moveTo(DriveApp.getFolderById(PROPS.getProperty('FOLDER_ID')));
    return ss.getId();
  },
  uploadPublic(dataUrl, name) {
    const m = String(dataUrl).match(/^data:([\w\/+.-]+);base64,(.*)$/);
    if (!m) throw new Error('Berkas tidak valid');
    const root = DriveApp.getFolderById(PROPS.getProperty('FOLDER_ID'));
    const it = root.getFoldersByName('Publik');
    const folder = it.hasNext() ? it.next() : root.createFolder('Publik');
    const f = folder.createFile(Utilities.newBlob(Utilities.base64Decode(m[2]), m[1], name));
    f.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    return { url: 'https://drive.google.com/thumbnail?id=' + f.getId() + '&sz=w600', id: f.getId() };
  },
  audit(email, aksi, detail) {
    try { master_().getSheetByName('audit').appendRow([new Date(), email || 'publik', aksi, String(detail || '').slice(0, 500)]); } catch (e) { }
  }
};
