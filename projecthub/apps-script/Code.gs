/**
 * ==================================================================
 *  ProjectHub — Backend API (Google Apps Script)
 *  Database : Google Sheets (script terikat ke spreadsheet)
 *  Email    : MailApp (Google Workspace, ±1.500 penerima/hari)
 *  Akun     : Super Admin, Manajemen, Admin Organisasi, Anggota
 *  Proyek   : Team Lead, Adviser, Admin, Project Officer, Consultant, Researcher, Team Member
 * ==================================================================
 *  LANGKAH PERTAMA (lihat juga README.md di repositori):
 *  1. Pastikan CONFIG.APP_URL = alamat halaman ProjectHub Anda.
 *  2. Jalankan fungsi setup() sekali dari editor (Run ▶ setup).
 *     → membuat semua sheet dan trigger pengingat.
 *  3. Deploy ▶ New deployment ▶ Web app
 *     Execute as: Me | Who has access: Anyone
 *  4. Buka aplikasi ▶ Daftar dengan email PEMILIK script ini.
 *     → akun pertama otomatis menjadi Super Admin.
 *     → orang lain yang mendaftar menunggu persetujuan Super Admin / Admin Organisasi.
 *  Saat memperbarui kode: Deploy ▶ Manage deployments ▶ Edit ▶ New version
 *  (URL /exec tetap sama).
 * ==================================================================
 */

const CONFIG = {
  APP_NAME: 'ProjectHub',
  APP_URL: 'https://cphi-pikat.com/projecthub/',
  TIMEZONE: 'Asia/Makassar',
  SPREADSHEET_ID: '',                // kosongkan jika script dibuat dari Extensions ▸ Apps Script
  SESSION_SECONDS: 6 * 60 * 60,      // maksimum CacheService = 6 jam (diperpanjang tiap aktivitas)
  REMINDER_DAYS: [7, 3, 1, 0],       // H-7, H-3, H-1, hari H (+ semua yang terlambat)
  MAX_LOGIN_ATTEMPTS: 5,
  ALLOWED_DOMAINS: [],               // mis. ['kampus.ac.id', 'firma.co.id']; kosong = semua domain boleh mendaftar
  AUTO_APPROVE: false,               // true = pendaftar langsung aktif tanpa persetujuan Admin
  OTP_MINUTES: 10,                   // masa berlaku kode verifikasi email
  MAX_OTP_PER_HOUR: 5,               // batas pengiriman kode per email per jam
  LOCKOUT_SECONDS: 15 * 60
};

const VERSION = '2026.12.26-1'; // samakan dengan APP_VERSION di index.html

/** Role DI DALAM proyek. Satu akun bisa punya role berbeda di tiap proyek. */
const ROLES = {
  LEAD: 'Team Lead', ADVISER: 'Adviser', ADMINP: 'Admin', PO: 'Project Officer',
  CONSULTANT: 'Consultant', RESEARCHER: 'Researcher', MEMBER: 'Team Member'
};
const PROJECT_ROLES = [ROLES.LEAD, ROLES.ADVISER, ROLES.ADMINP, ROLES.PO, ROLES.CONSULTANT, ROLES.RESEARCHER, ROLES.MEMBER];
/** Nama role lama di kolom `team` dibaca sebagai role baru; ditulis ulang saat susunan tim disimpan. */
const OLD_ROLES = { 'Director': ROLES.LEAD, 'Admin Proyek': ROLES.ADMINP, 'Technical Officer': ROLES.MEMBER };
/**
 * HAK AKSES PER ROLE. Team Lead selalu punya semua hak (susunan tim, undangan, nilai kontrak, hapus proyek).
 *  MANAGE_ROLES  : kelola milestone, deliverable, tugas, info proyek, dan melihat timesheet anggota
 *  REWARD_ROLES  : melihat nilai kontrak & reward seluruh tim
 *  FINANCE_ROLES : mengubah honor & pengaturan keuangan (harus ada juga di REWARD_ROLES)
 * Agar Project Officer ikut melihat reward, tambahkan ROLES.PO ke REWARD_ROLES (dan FINANCE_ROLES jika boleh mengubah).
 */
const MANAGE_ROLES = [ROLES.LEAD, ROLES.ADMINP, ROLES.PO];
const REWARD_ROLES = [ROLES.LEAD, ROLES.ADMINP, ROLES.ADVISER];
const FINANCE_ROLES = [ROLES.LEAD, ROLES.ADMINP];
const MAX_INVITES = 20; // akun baru yang bisa diundang satu orang per 6 jam
/** Jenis AKUN (tingkat workspace): Admin menyetujui pendaftar & mengelola akun. */
/**
 * Jenis AKUN (tingkat organisasi):
 *  - Super Admin : melihat & mengelola semua proyek TIM (setara Team Lead), kelola akun, tunjuk Super Admin lain.
 *                  Pemilik aplikasi selalu Super Admin. Nilai lama 'Director' di sheet Users dianggap Super Admin.
 *  - Manajemen   : memonitor SEMUA proyek berafiliasi (lihat ORGS) termasuk nilai kontrak & reward, tanpa bisa mengubah.
 *                  Hanya Super Admin yang dapat menunjuk akun Manajemen.
 *  - Admin       : Admin Organisasi — hanya mengurus akun (setujui, nonaktifkan, reset password).
 *  - Anggota     : akun biasa.
 * Proyek PERSONAL tanpa afiliasi hanya terlihat oleh pemiliknya, termasuk bagi Super Admin.
 */
const ACCOUNT = { SUPER: 'Super Admin', MGMT: 'Manajemen', ADMIN: 'Admin', MEMBER: 'Anggota' };
const ACCOUNT_TYPES = [ACCOUNT.SUPER, ACCOUNT.MGMT, ACCOUNT.ADMIN, ACCOUNT.MEMBER];
/**
 * AFILIASI ORGANISASI. Proyek yang memakai salah satu nama di bawah ini (tim maupun personal) selalu terlihat:
 *  - oleh Manajemen & Super Admin : semuanya, termasuk nilai kontrak dan reward;
 *  - oleh semua akun aktif        : tim, peran, durasi, tugas, progres, luaran, partner, total jam — TANPA nilai kontrak & reward.
 * Untuk menambah organisasi: tambahkan di sini DAN di ORGS pada index.html.
 */
const ORGS = ['CPHI', 'PIKAT'];
const NO_ORG = 'Tanpa Afiliasi';
const CLOSED = ['Selesai', 'Dibatalkan'];

const SCHEMA = {
  Users: ['id', 'name', 'email', 'role', 'active', 'passwordHash', 'salt', 'mustChange', 'createdAt'],
  Projects: ['id', 'code', 'name', 'client', 'category', 'mode', 'status', 'contractValue', 'currency',
    'startDate', 'endDate', 'leadId', 'memberIds', 'ownerId', 'description', 'createdAt', 'updatedAt', 'team', 'docLink',
    'affiliation', 'partners', 'fundingSource', 'outputs', 'rewardScheme', 'rewardNote'],
  Milestones: ['id', 'projectId', 'name', 'dueDate', 'weight', 'status', 'createdAt', 'updatedAt'],
  Deliverables: ['id', 'projectId', 'milestoneId', 'name', 'picId', 'dueDate', 'status', 'link', 'createdAt', 'updatedAt'],
  Tasks: ['id', 'projectId', 'title', 'assigneeId', 'priority', 'status', 'dueDate', 'description', 'createdAt', 'updatedAt', 'deliverableId'],
  ActivityLog: ['timestamp', 'userId', 'action', 'entity', 'entityId', 'projectId', 'detail'],
  Timesheets: ['id', 'userId', 'projectId', 'taskId', 'date', 'hours', 'note', 'createdAt', 'updatedAt'],
  Finance: ['id', 'projectId', 'userId', 'name', 'position', 'basis', 'rate', 'qty', 'taxPct', 'instFeePct',
    'donationPct', 'otherDeduction', 'note', 'createdAt', 'updatedAt', 'updatedBy',
    'nonCash', 'payStatus', 'paidAmount', 'payDate'],
  ProjectFinance: ['id', 'instFeePct', 'contractTaxPct', 'otherCosts', 'defaultTaxPct', 'defaultInstFeePct',
    'defaultDonationPct', 'note', 'updatedAt', 'updatedBy'] // id = id proyek
};

/* ============================ ROUTER ============================ */

const PUBLIC_ACTIONS = ['login', 'appInfo', 'registerStart', 'registerVerify', 'forgotStart', 'forgotVerify'];
const ACTIONS = {
  login: login_,
  appInfo: appInfo_,
  registerStart: registerStart_,
  registerVerify: registerVerify_,
  forgotStart: forgotStart_,
  forgotVerify: forgotVerify_,
  logout: logout_,
  changePassword: changePassword_,
  bootstrap: bootstrap_,
  ping: ping_,
  activityLog: activityLog_,
  diag: diag_,
  saveProject: saveProject_,
  deleteProject: deleteProject_,
  saveAffiliation: saveAffiliation_,
  saveInvite: saveInvite_,
  saveMilestone: saveMilestone_,
  deleteMilestone: deleteMilestone_,
  saveDeliverable: saveDeliverable_,
  deleteDeliverable: deleteDeliverable_,
  saveTask: saveTask_,
  deleteTask: deleteTask_,
  saveTimesheet: saveTimesheet_,
  deleteTimesheet: deleteTimesheet_,
  saveFinance: saveFinance_,
  deleteFinance: deleteFinance_,
  saveProjectFinance: saveProjectFinance_,
  saveUser: saveUser_,
  resetPassword: resetPassword_
};

function doGet() {
  return json_({ ok: true, data: { app: CONFIG.APP_NAME, status: 'running', version: VERSION, time: now_() } });
}

function doPost(e) {
  let out;
  try {
    const req = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    const fn = ACTIONS[req.action];
    if (!fn) throw err_('Aksi tidak dikenal: ' + req.action);
    const user = PUBLIC_ACTIONS.indexOf(req.action) >= 0 ? null : auth_(req.token);
    out = { ok: true, data: fn(req.payload || {}, user, req.token), rev: getRev_(), version: VERSION };
  } catch (ex) {
    console.error(ex);
    out = { ok: false, error: ex.message || String(ex), code: ex.code || 'ERR', version: VERSION };
  }
  return json_(out);
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

/* ============================ SETUP ============================= */

function setup() {
  const ss = ss_();
  Object.keys(SCHEMA).forEach(function (name) {
    let sh = ss.getSheetByName(name);
    if (!sh) sh = ss.insertSheet(name);
    const headers = SCHEMA[name];
    sh.getRange(1, 1, sh.getMaxRows(), headers.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, headers.length).setValues([headers])
      .setFontWeight('bold').setBackground('#1f2937').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  });
  const def = ss.getSheetByName('Sheet1') || ss.getSheetByName('Sheet 1');
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(def);
  // Sembunyikan kolom hash password
  const us = ss.getSheetByName('Users');
  us.hideColumns(SCHEMA.Users.indexOf('passwordHash') + 1, 2);

  installTriggers();
  if (!readAll_('Users').length) {
    Logger.log('Belum ada akun. Setelah deploy, buka %s lalu klik "Daftar" dengan email %s — akun pertama otomatis menjadi Super Admin.',
      CONFIG.APP_URL, ownerEmail_());
  }
  Logger.log('Setup selesai. Sisa kuota email hari ini: %s', MailApp.getRemainingDailyQuota());
}

function installTriggers() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (['dailyReminders', 'weeklyDigest', 'onSheetEdit'].indexOf(t.getHandlerFunction()) >= 0) ScriptApp.deleteTrigger(t);
  });
  ScriptApp.newTrigger('onSheetEdit').forSpreadsheet(ss_()).onEdit().create();
  ScriptApp.newTrigger('dailyReminders').timeBased().everyDays(1).atHour(7).inTimezone(CONFIG.TIMEZONE).create();
  ScriptApp.newTrigger('weeklyDigest').timeBased().onWeekDay(ScriptApp.WeekDay.MONDAY).atHour(7)
    .inTimezone(CONFIG.TIMEZONE).create();
}

function checkQuota() {
  Logger.log('Sisa kuota email hari ini: %s', MailApp.getRemainingDailyQuota());
}

/* ============================ AUTH ============================== */

function login_(p) {
  const email = String(p.email || '').trim().toLowerCase();
  const cache = CacheService.getScriptCache();
  const failKey = 'fail_' + email;
  const fails = Number(cache.get(failKey) || 0);
  if (fails >= CONFIG.MAX_LOGIN_ATTEMPTS) throw err_('Terlalu banyak percobaan. Coba lagi dalam 15 menit.', 'LOCKED');
  const u = readAll_('Users').find(function (x) { return x.email.toLowerCase() === email; });
  if (!u || hash_(String(p.password || ''), u.salt) !== u.passwordHash) {
    cache.put(failKey, String(fails + 1), CONFIG.LOCKOUT_SECONDS);
    throw err_('Email atau password salah.', 'AUTH_FAIL');
  }
  cache.remove(failKey);
  if (u.active === 'pending') throw err_('Akun Anda masih menunggu persetujuan admin. Anda akan menerima email setelah disetujui.', 'PENDING');
  if (u.active !== 'yes') throw err_('Akun Anda tidak aktif. Silakan hubungi admin.', 'INACTIVE');
  return startSession_(u);
}

function startSession_(u) {
  const token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  CacheService.getScriptCache().put('s_' + token, u.id, CONFIG.SESSION_SECONDS);
  return { token: token, user: publicUser_(u) };
}

/* ========================== ONBOARDING ========================== */

function appInfo_() {
  return {
    appName: CONFIG.APP_NAME,
    hasUsers: readAll_('Users').length > 0,
    allowedDomains: CONFIG.ALLOWED_DOMAINS,
    autoApprove: CONFIG.AUTO_APPROVE
  };
}

/** Langkah 1 pendaftaran: validasi data lalu kirim kode verifikasi ke email. */
function registerStart_(p) {
  const name = String(p.name || '').trim();
  const email = normEmail_(p.email);
  if (!name) throw err_('Nama wajib diisi.');
  validateEmail_(email);
  validatePassword_(p.password);
  const users = readAll_('Users');
  if (users.some(function (u) { return u.email.toLowerCase() === email; })) {
    throw err_('Email ini sudah terdaftar. Silakan masuk, atau gunakan "Lupa password".');
  }
  if (!users.length && email !== ownerEmail_()) {
    throw err_('Akun pertama (Super Admin) harus didaftarkan dengan email pemilik aplikasi.');
  }
  throttleOtp_(email);
  const salt = Utilities.getUuid();
  const code = otp_();
  CacheService.getScriptCache().put('reg_' + email, JSON.stringify({
    name: name, salt: salt, hash: hash_(String(p.password), salt), code: code, tries: 0
  }), CONFIG.OTP_MINUTES * 60);
  sendMail_(email, 'Kode verifikasi: ' + code, 'Verifikasi email Anda',
    '<p>Halo ' + esc_(name) + ',</p><p>Masukkan kode berikut untuk menyelesaikan pendaftaran:</p>' + codeBox_(code) +
    '<p style="color:#6b7280">Kode berlaku ' + CONFIG.OTP_MINUTES + ' menit. Abaikan email ini jika Anda tidak merasa mendaftar.</p>', true);
  return { sent: true, minutes: CONFIG.OTP_MINUTES };
}

/** Langkah 2 pendaftaran: cek kode, buat akun. Akun pertama = Super Admin aktif. */
function registerVerify_(p) {
  const email = normEmail_(p.email);
  const data = takeOtp_('reg_' + email, p.code);
  const res = withLock_(function () {
    const all = readAll_('Users');
    if (all.some(function (u) { return u.email.toLowerCase() === email; })) throw err_('Email ini sudah terdaftar.');
    const first = all.length === 0;
    if (first && email !== ownerEmail_()) throw err_('Akun pertama harus memakai email pemilik aplikasi.');
    const rec = {
      id: uid_('USR'), name: data.name, email: email,
      role: first ? ACCOUNT.SUPER : ACCOUNT.MEMBER,
      active: (first || CONFIG.AUTO_APPROVE) ? 'yes' : 'pending',
      passwordHash: data.hash, salt: data.salt, mustChange: 'no', createdAt: now_()
    };
    insert_('Users', rec);
    return { rec: rec, first: first };
  });
  if (res.rec.active === 'yes') {
    const s = startSession_(res.rec);
    s.first = res.first;
    return s;
  }
  notifyAdminsNewUser_(res.rec);
  return { pending: true };
}

/** Lupa password langkah 1: kirim kode (respon selalu sama agar email tidak bisa ditebak). */
function forgotStart_(p) {
  const email = normEmail_(p.email);
  validateEmail_(email, true);
  const u = readAll_('Users').find(function (x) { return x.email.toLowerCase() === email; });
  if (u && u.active === 'yes') {
    throttleOtp_(email);
    const code = otp_();
    CacheService.getScriptCache().put('fp_' + email, JSON.stringify({ code: code, tries: 0 }), CONFIG.OTP_MINUTES * 60);
    sendMail_(email, 'Kode reset password: ' + code, 'Reset password',
      '<p>Halo ' + esc_(u.name) + ',</p><p>Gunakan kode berikut untuk membuat password baru:</p>' + codeBox_(code) +
      '<p style="color:#6b7280">Kode berlaku ' + CONFIG.OTP_MINUTES + ' menit. Abaikan email ini jika Anda tidak memintanya.</p>', true);
  }
  return { sent: true, minutes: CONFIG.OTP_MINUTES };
}

/** Lupa password langkah 2: cek kode, simpan password baru, langsung masuk. */
function forgotVerify_(p) {
  const email = normEmail_(p.email);
  validatePassword_(p.newPassword);
  takeOtp_('fp_' + email, p.code);
  const u = readAll_('Users').find(function (x) { return x.email.toLowerCase() === email; });
  if (!u || u.active !== 'yes') throw err_('Akun tidak ditemukan atau tidak aktif.');
  const rec = withLock_(function () {
    const salt = Utilities.getUuid();
    return update_('Users', u.id, { salt: salt, passwordHash: hash_(String(p.newPassword), salt), mustChange: 'no' });
  });
  CacheService.getScriptCache().remove('fail_' + email);
  return startSession_(rec);
}

function takeOtp_(key, code) {
  const cache = CacheService.getScriptCache();
  const raw = cache.get(key);
  if (!raw) throw err_('Kode sudah kedaluwarsa. Silakan kirim ulang kode.', 'OTP_EXPIRED');
  const data = JSON.parse(raw);
  if (String(code || '').replace(/\s/g, '') !== data.code) {
    data.tries = (data.tries || 0) + 1;
    if (data.tries >= 5) {
      cache.remove(key);
      throw err_('Terlalu banyak percobaan. Silakan kirim ulang kode.', 'OTP_EXPIRED');
    }
    cache.put(key, JSON.stringify(data), CONFIG.OTP_MINUTES * 60);
    throw err_('Kode verifikasi salah. Sisa percobaan: ' + (5 - data.tries) + '.');
  }
  cache.remove(key);
  return data;
}

function throttleOtp_(email) {
  const cache = CacheService.getScriptCache();
  const key = 'otpn_' + email;
  const n = Number(cache.get(key) || 0);
  if (n >= CONFIG.MAX_OTP_PER_HOUR) throw err_('Terlalu banyak permintaan kode. Coba lagi dalam 1 jam.');
  cache.put(key, String(n + 1), 3600);
}

function otp_() { return String(100000 + Math.floor(Math.random() * 900000)); }

function normEmail_(e) { return String(e || '').trim().toLowerCase(); }

function validateEmail_(email, skipDomain) {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw err_('Format email tidak valid.');
  const domains = CONFIG.ALLOWED_DOMAINS || [];
  if (!skipDomain && domains.length && domains.indexOf(email.split('@')[1]) < 0) {
    throw err_('Pendaftaran hanya untuk email ' + domains.map(function (d) { return '@' + d; }).join(', ') + '.');
  }
}

function ownerEmail_() {
  return String(Session.getEffectiveUser().getEmail() || '').toLowerCase();
}

function codeBox_(code) {
  return '<p style="font-size:30px;font-weight:bold;letter-spacing:8px;background:#eef2ff;color:#4338ca;' +
    'padding:14px 20px;border-radius:10px;display:inline-block;font-family:monospace">' + esc_(code) + '</p>';
}

function auth_(token) {
  if (!token) throw err_('Sesi berakhir, silakan login ulang.', 'AUTH');
  const cache = CacheService.getScriptCache();
  const uid = cache.get('s_' + token);
  if (!uid) throw err_('Sesi berakhir, silakan login ulang.', 'AUTH');
  const u = findById_('Users', uid);
  if (!u || u.active !== 'yes') throw err_('Akun tidak aktif.', 'AUTH');
  cache.put('s_' + token, uid, CONFIG.SESSION_SECONDS); // sliding session
  return u;
}

function logout_(p, user, token) {
  CacheService.getScriptCache().remove('s_' + token);
  return true;
}

function changePassword_(p, user) {
  if (hash_(String(p.oldPassword || ''), user.salt) !== user.passwordHash) throw err_('Password lama salah.');
  validatePassword_(p.newPassword);
  withLock_(function () {
    const salt = Utilities.getUuid();
    update_('Users', user.id, { salt: salt, passwordHash: hash_(String(p.newPassword), salt), mustChange: 'no' });
  });
  return true;
}

function validatePassword_(pw) {
  if (!pw || String(pw).length < 8) throw err_('Password minimal 8 karakter.');
}

function hash_(password, salt) {
  let h = String(salt) + ':' + String(password);
  for (let i = 0; i < 200; i++) {
    h = Utilities.base64Encode(Utilities.computeDigest(
      Utilities.DigestAlgorithm.SHA_256, h + String(salt), Utilities.Charset.UTF_8));
  }
  return h;
}

function randomPassword_() {
  const c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789';
  let s = '';
  for (let i = 0; i < 10; i++) s += c.charAt(Math.floor(Math.random() * c.length));
  return s;
}

function publicUser_(u) {
  return { id: u.id, name: u.name, email: u.email, role: accountType_(u), active: u.active, mustChange: u.mustChange, createdAt: u.createdAt };
}

/* ========================= PERMISSIONS ========================== */

/** Admin akun. Nilai lama 'Director' di sheet Users juga dianggap Admin. */
function isSuper_(u) {
  if (!u || !u.id) return false;
  return u.role === ACCOUNT.SUPER || u.role === 'Director' || String(u.email || '').toLowerCase() === ownerEmail_();
}
/** Boleh mengurus akun: Super Admin atau Admin Organisasi. */
function isAdmin_(u) { return !!u && (isSuper_(u) || u.role === ACCOUNT.ADMIN); }
/** Boleh memonitor semua proyek berafiliasi, termasuk nilai kontrak & reward. */
function isMgmt_(u) { return !!u && (isSuper_(u) || u.role === ACCOUNT.MGMT); }
function accountType_(u) {
  if (isSuper_(u)) return ACCOUNT.SUPER;
  return u && (u.role === ACCOUNT.MGMT || u.role === ACCOUNT.ADMIN) ? u.role : ACCOUNT.MEMBER;
}
function accountLabel_(u) { const t = accountType_(u); return t === ACCOUNT.ADMIN ? 'Admin Organisasi' : t; }
/** Akun yang hanya boleh diubah/direset Super Admin (karena bisa melihat reward semua proyek). */
function isProtected_(u) { return isMgmt_(u); }

/** Daftar organisasi pada sebuah proyek, mis. ['CPHI', 'PIKAT']. Kosong = belum diisi atau tanpa afiliasi. */
function orgsOf_(p) {
  const have = splitIds_(p && p.affiliation).map(function (x) { return x.toUpperCase(); });
  return ORGS.filter(function (o) { return have.indexOf(o.toUpperCase()) >= 0; });
}
function isOrg_(p) { return orgsOf_(p).length > 0; }
/** Memeriksa & merapikan nilai afiliasi kiriman frontend. */
function cleanAffiliation_(v) {
  const orgs = orgsOf_({ affiliation: v });
  if (orgs.length) return orgs.join(',');
  if (String(v || '').trim().toLowerCase() === NO_ORG.toLowerCase()) return NO_ORG;
  throw err_('Afiliasi proyek wajib dipilih: ' + ORGS.join(', ') + ', atau ' + NO_ORG + '.');
}
/** Afiliasi yang sudah dipakai tidak bisa dilepas sendiri, supaya proyek tidak hilang dari pantauan manajemen. */
function guardAffiliation_(user, before, next) {
  if (before && isOrg_(before) && !isOrg_({ affiliation: next }) && !isSuper_(user)) {
    throw err_('Proyek ini sudah berafiliasi ' + orgsOf_(before).join(' & ') + '. Hanya Super Admin yang dapat melepas afiliasinya.', 'FORBIDDEN');
  }
}

/**
 * Susunan tim proyek disimpan di kolom `team` dengan format:
 *   USR-aaa:Team Lead; USR-bbb:Consultant; USR-ccc:Team Member
 * Proyek lama (tanpa kolom team) diturunkan dari ownerId / leadId / memberIds.
 */
function teamOf_(p) {
  if (p.mode === 'personal') return [{ userId: p.ownerId, role: ROLES.LEAD }];
  const out = [];
  const add = function (id, role) {
    id = String(id || '').trim(); role = OLD_ROLES[role] || role;
    if (id && PROJECT_ROLES.indexOf(role) >= 0 && !out.some(function (m) { return m.userId === id; })) out.push({ userId: id, role: role });
  };
  if (String(p.team || '').trim()) {
    String(p.team).split(';').forEach(function (part) {
      const i = part.indexOf(':');
      if (i > 0) add(part.slice(0, i), part.slice(i + 1).trim());
    });
  } else {
    add(p.ownerId, ROLES.LEAD);
    add(p.leadId, ROLES.LEAD);
    splitIds_(p.memberIds).forEach(function (id) { add(id, ROLES.MEMBER); });
  }
  return out;
}

function serializeTeam_(team) {
  return team.map(function (m) { return m.userId + ':' + m.role; }).join('; ');
}

/** Role yang benar-benar tercatat di susunan tim, atau null. */
function memberRole_(u, p) {
  const m = teamOf_(p).find(function (x) { return x.userId === u.id; });
  return m ? m.role : null;
}

/**
 * Role EFEKTIF user di proyek: role di susunan tim; jika bukan anggota tetapi Super Admin
 * dan proyeknya proyek tim → diperlakukan sebagai Team Lead. Proyek personal tidak terpengaruh.
 */
function roleIn_(u, p) {
  const r = memberRole_(u, p);
  if (r) return r;
  if (p.mode !== 'personal' && isSuper_(u)) return ROLES.LEAD;
  return null;
}

/**
 * canView_ = ikut di dalam proyek (boleh membuka ruang kerja, membuat tugas sendiri, mencatat jam).
 * Melihat proyek berafiliasi milik tim lain TIDAK lewat sini, tetapi lewat orgData_ yang sudah disaring dan hanya-baca.
 */
function canView_(u, p) {
  if (p.mode === 'personal') return p.ownerId === u.id;
  return !!roleIn_(u, p) || !!assignedTo_(u)[p.id];
}

/** Proyek tempat user punya tugas/deliverable, agar tetap terlihat walau belum masuk susunan tim. */
function assignedTo_(u) {
  const key = '__asg_' + u.id;
  if (!MEMO_[key]) {
    const s = {};
    readAll_('Tasks').forEach(function (t) { if (t.assigneeId === u.id) s[t.projectId] = true; });
    readAll_('Deliverables').forEach(function (d) { if (d.picId === u.id) s[d.projectId] = true; });
    MEMO_[key] = s;
  }
  return MEMO_[key];
}

/** Team Lead: semua hak, termasuk nilai kontrak, susunan tim, undangan, dan hapus proyek. */
function canAdminProject_(u, p) { return roleIn_(u, p) === ROLES.LEAD; }
function canManage_(u, p) { return MANAGE_ROLES.indexOf(roleIn_(u, p)) >= 0; }
function canSeeValue_(u, p) { return REWARD_ROLES.indexOf(roleIn_(u, p)) >= 0; }
function canFinance_(u, p) { return FINANCE_ROLES.indexOf(roleIn_(u, p)) >= 0; }

function requireAdmin_(u) {
  if (!isAdmin_(u)) throw forbidden_();
}

function forbidden_() { return err_('Anda tidak memiliki akses untuk tindakan ini.', 'FORBIDDEN'); }

/**
 * Memeriksa susunan tim kiriman frontend: [{userId, role}] atau undangan [{email, name, role}].
 * Tidak menulis apa pun; akun undangan baru dibuat oleh applyInvites_ setelah seluruh pemeriksaan lolos.
 */
function cleanTeam_(team, users) {
  if (typeof team === 'string') { try { team = JSON.parse(team); } catch (e) { team = []; } }
  const byId = indexBy_(users, 'id');
  const out = [];
  (Array.isArray(team) ? team : []).forEach(function (m) {
    let id = String(m && m.userId || '').trim(), u = byId[id];
    const role = String(m && m.role || '').trim(), email = normEmail_(m && m.email);
    if (PROJECT_ROLES.indexOf(role) < 0 || (!id && !email)) return;
    if (!id) {
      validateEmail_(email);
      u = users.find(function (x) { return x.email.toLowerCase() === email; });
      if (u && u.active === 'no') throw err_('Akun ' + email + ' dinonaktifkan. Hubungi Admin Organisasi untuk mengaktifkannya.');
      id = u ? u.id : '';
      if (!u || u.active === 'pending') {
        const name = u ? u.name : String(m.name || '').trim().slice(0, 100);
        if (!name) throw err_('Isi nama untuk undangan ' + email + '.');
        if (!out.some(function (x) { return x.invite && x.invite.email === email; })) out.push({ userId: id, role: role, invite: { email: email, name: name } });
        return;
      }
    }
    if (out.some(function (x) { return x.userId === id; })) return;
    if (!u || u.active !== 'yes') throw err_('Anggota tim tidak dikenal atau belum aktif.');
    out.push({ userId: id, role: role });
  });
  return out;
}

/** Membuat/mengaktifkan akun yang diundang dan mengisi userId-nya. Dipanggil di dalam withLock_. */
function applyInvites_(team, user) {
  const list = team.filter(function (m) { return m.invite; }), made = [];
  if (!list.length) return made;
  const cache = CacheService.getScriptCache(), key = 'inv_' + user.id;
  const fresh = list.filter(function (m) { return !m.userId; }).length, used = Number(cache.get(key) || 0);
  if (fresh && used + fresh > MAX_INVITES) throw err_('Batas undangan akun baru tercapai (' + MAX_INVITES + ' per 6 jam). Coba lagi nanti.');
  if (fresh) cache.put(key, String(used + fresh), 6 * 60 * 60);
  list.forEach(function (m) {
    if (m.userId) made.push({ rec: update_('Users', m.userId, { active: 'yes' }), role: m.role }); // pendaftar yang menunggu persetujuan
    else {
      const temp = randomPassword_(), rec = createUser_({ name: m.invite.name, email: m.invite.email }, temp);
      m.userId = rec.id; made.push({ rec: rec, temp: temp, role: m.role });
    }
    delete m.invite;
  });
  return made;
}

/** Email untuk akun hasil undangan + pemberitahuan ke pengelola akun. Mengembalikan email yang gagal terkirim. */
function sendInvites_(made, actor, project) {
  const failed = [];
  made.forEach(function (x) {
    const ok = x.temp ? sendWelcome_(x.rec, x.temp, { actor: actor, project: project, role: x.role })
      : sendMail_(x.rec.email, 'Akun Anda sudah aktif', 'Akun Anda sudah aktif', '<p>Halo ' + esc_(x.rec.name) + ',</p><p>' + esc_(actor.name) +
        ' mengundang Anda ke proyek <b>' + esc_(project.name) + '</b>, sehingga akun Anda langsung aktif. Masuk dengan password yang Anda buat saat mendaftar.</p>');
    if (!ok) failed.push(x.rec.email);
  });
  if (made.length) readAll_('Users').filter(function (u) { return isAdmin_(u) && u.active === 'yes' && u.id !== actor.id; }).forEach(function (u) {
    sendMail_(u.email, 'Akun baru lewat undangan proyek', 'Akun baru lewat undangan proyek',
      '<p>' + esc_(actor.name) + ' mengundang orang berikut. Akunnya sudah aktif:</p>' +
      itemTable_(made.map(function (x) { return [x.rec.name, x.rec.email + ' (' + x.role + ')']; }).concat([['Proyek', project.name]])) +
      '<p>Jika tidak sesuai, nonaktifkan akunnya di menu <b>Tim &amp; Akses</b>.</p>');
  });
  return failed;
}

/** Proyek untuk frontend + akun baru hasil undangan (agar namanya langsung tampil). */
function projectReply_(user, rec, made, actorMailFailed) {
  const out = decorateProject_(user, rec);
  out.newUsers = made.map(function (x) { return publicUser_(x.rec); });
  out.mailFailed = actorMailFailed;
  return out;
}

/** Team Lead menambahkan anggota yang sudah punya akun atau mengundang orang baru: {projectId, members: [...]}. */
function saveInvite_(p, user) {
  const res = withLock_(function () {
    const before = mustFind_('Projects', p.projectId);
    if (!canAdminProject_(user, before)) throw err_('Hanya Team Lead proyek yang dapat mengundang anggota.', 'FORBIDDEN');
    if (before.mode === 'personal') throw err_('Ubah proyek ini menjadi proyek tim terlebih dahulu.');
    const cur = teamOf_(before);
    const add = cleanTeam_(p.members, readAll_('Users')).filter(function (m) { return !m.userId || !cur.some(function (c) { return c.userId === m.userId; }); });
    if (!add.length) throw err_('Tidak ada anggota baru untuk ditambahkan. Mungkin orang tersebut sudah ada di tim.');
    const made = applyInvites_(add, user);
    const rec = update_('Projects', before.id, Object.assign({ updatedAt: now_() }, teamFields_(cur.concat(add))));
    log_(user, 'menambah anggota', 'Proyek', rec.id, rec.id, rec.name + ' [' + add.length + ' orang]');
    return { before: before, rec: rec, made: made };
  });
  const failed = sendInvites_(res.made, user, res.rec);
  notifyProjectMembers_(user, res.before, res.rec, res.made);
  return projectReply_(user, res.rec, res.made, failed);
}

/** Kolom susunan tim; leadId & memberIds tetap diisi agar mudah dibaca di Sheets. */
function teamFields_(team) {
  const lead = team.find(function (m) { return m.role === ROLES.LEAD; }) || team[0];
  return {
    team: serializeTeam_(team), leadId: lead.userId,
    memberIds: team.filter(function (m) { return m.userId !== lead.userId; }).map(function (m) { return m.userId; }).join(',')
  };
}

/* =========================== BOOTSTRAP ========================== */

/** Cek ringan untuk sinkronisasi: hanya mengembalikan nomor versi data. */
function ping_() {
  return { rev: getRev_() };
}

/** Panel "Status koneksi": membantu memastikan semua perangkat membaca database yang sama. */
function diag_(p, user) {
  const all = readAll_('Projects');
  const vis = all.filter(function (x) { return canView_(user, x); });
  const admin = isAdmin_(user);
  const ss = ss_();
  const roles = {};
  vis.forEach(function (x) { const r = memberRole_(user, x) || (x.mode !== 'personal' && isSuper_(user) ? 'Super Admin (bukan anggota)' : x.mode === 'personal' ? 'Pemilik' : 'Penerima tugas'); roles[r] = (roles[r] || 0) + 1; });
  return {
    version: VERSION,
    rev: getRev_(),
    serverTime: now_(),
    me: { id: user.id, email: user.email, role: accountType_(user) },
    database: admin ? { name: ss.getName(), id: ss.getId() } : { id: String(ss.getId()).slice(-6) },
    counts: {
      projectsTotal: admin ? all.length : undefined,
      projectsVisible: vis.length,
      team: vis.filter(function (x) { return x.mode !== 'personal'; }).length,
      personal: vis.filter(function (x) { return x.mode === 'personal'; }).length,
      tasksAssignedToMe: readAll_('Tasks').filter(function (t) { return t.assigneeId === user.id; }).length,
      users: readAll_('Users').length,
      roles: roles
    }
  };
}

function bootstrap_(p, user) {
  const rev = getRev_(); // dibaca sebelum data agar tidak ada perubahan yang terlewat
  const projects = readAll_('Projects').filter(function (x) { return canView_(user, x); });
  const ids = {};
  projects.forEach(function (x) { ids[x.id] = true; });
  const inP = function (r) { return ids[r.projectId]; };
  const admin = isAdmin_(user);
  const managed = {}, rewards = {};
  projects.forEach(function (x) { if (canManage_(user, x)) managed[x.id] = true; if (canSeeValue_(user, x)) rewards[x.id] = true; });
  const since = shiftDate_(today_(), -200);
  return {
    me: publicUser_(user),
    users: readAll_('Users').filter(function (x) { return admin || x.active === 'yes'; }).map(publicUser_),
    projects: projects.map(function (x) { return decorateProject_(user, x); }),
    milestones: readAll_('Milestones').filter(inP),
    deliverables: readAll_('Deliverables').filter(inP),
    tasks: readAll_('Tasks').filter(inP),
    activity: readAll_('ActivityLog').filter(function (a) { return inP(a) && logVisible_(a, rewards); }).slice(-40).reverse(),
    // Timesheet: milik sendiri + milik anggota di proyek yang Anda kelola (MANAGE_ROLES), 200 hari terakhir
    timesheets: readAll_('Timesheets').filter(function (t) {
      return ids[t.projectId] && t.date >= since && (t.userId === user.id || managed[t.projectId]);
    }),
    // Keuangan: hanya untuk role di REWARD_ROLES
    finance: readAll_('Finance').filter(function (f) { return rewards[f.projectId]; }),
    projectFinance: readAll_('ProjectFinance').filter(function (f) { return rewards[f.id]; }),
    myRewards: myRewards_(user), // honor milik sendiri di semua proyek
    org: orgData_(user),         // semua proyek berafiliasi, hanya-baca
    serverTime: now_(),
    rev: rev
  };
}

/** Catatan aktivitas keuangan hanya untuk role yang boleh melihat reward. */
function logVisible_(a, rewards) {
  return !/keuangan/i.test(a.entity) || !!rewards[a.projectId];
}

function only_(rec, keys) { const o = {}; keys.forEach(function (k) { o[k] = rec[k] === undefined ? '' : rec[k]; }); return o; }

/** Honor milik user sendiri. Honor orang lain tidak pernah ikut terkirim. */
function myRewards_(user) {
  const projects = indexBy_(readAll_('Projects'), 'id');
  return readAll_('Finance').filter(function (f) { return f.userId === user.id && projects[f.projectId]; }).map(function (f) {
    const o = only_(f, ['id', 'projectId', 'position', 'basis', 'nonCash', 'payStatus', 'payDate'].concat(FIN_NUM));
    const p = projects[f.projectId];
    o.projectName = p.name; o.currency = p.currency || 'IDR';
    return o;
  });
}

/**
 * Data Monitoring / Peta Kesibukan: SEMUA proyek berafiliasi, untuk semua akun aktif.
 * Kolom dipilih satu per satu, jadi kolom baru tidak otomatis ikut terbuka.
 * Nilai kontrak, reward, deskripsi & link dokumen hanya dikirim ke Manajemen / Super Admin.
 */
function orgData_(user) {
  const mg = isMgmt_(user), all = readAll_('Projects'), ids = {};
  const base = ['id', 'code', 'name', 'client', 'category', 'status', 'startDate', 'endDate', 'partners', 'fundingSource', 'outputs', 'updatedAt'];
  const extra = ['contractValue', 'currency', 'description', 'docLink', 'rewardScheme', 'rewardNote'];
  const projects = all.filter(isOrg_).map(function (x) {
    ids[x.id] = true;
    const o = only_(x, mg ? base.concat(extra) : base);
    o.mode = x.mode === 'personal' ? 'personal' : 'team';
    o.affiliation = orgsOf_(x).join(',');
    o.team = teamOf_(Object.assign({}, x, { mode: o.mode }));
    return o;
  });
  const inOrg = function (r) { return ids[r.projectId]; };
  const pick = function (name, keys) { return readAll_(name).filter(inOrg).map(function (r) { return only_(r, keys); }); };
  const since = shiftDate_(today_(), -30), hours = {};
  readAll_('Timesheets').filter(inOrg).forEach(function (t) { // hanya jumlah jam, tanpa isi catatan
    const k = t.projectId + '|' + t.userId, h = Number(t.hours) || 0;
    const o = hours[k] = hours[k] || { projectId: t.projectId, userId: t.userId, total: 0, last30: 0 };
    o.total += h; if (t.date >= since) o.last30 += h;
  });
  const out = {
    projects: projects,
    milestones: pick('Milestones', ['id', 'projectId', 'name', 'dueDate', 'weight', 'status']),
    deliverables: pick('Deliverables', ['id', 'projectId', 'name', 'picId', 'dueDate', 'status']),
    tasks: pick('Tasks', ['id', 'projectId', 'title', 'assigneeId', 'priority', 'status', 'dueDate']),
    hours: Object.keys(hours).map(function (k) { return hours[k]; }),
    finance: [], projectFinance: []
  };
  if (mg) {
    out.finance = readAll_('Finance').filter(inOrg);
    out.projectFinance = readAll_('ProjectFinance').filter(function (f) { return ids[f.id]; });
    out.unset = all.filter(function (x) { return !String(x.affiliation || '').trim(); }).length; // belum memilih afiliasi
  }
  return out;
}

function decorateProject_(user, x) {
  const c = Object.assign({}, x);
  c.mode = c.mode === 'personal' ? 'personal' : 'team';
  c.myRole = c.mode === 'personal' ? ROLES.LEAD : memberRole_(user, c); // role yang tercatat
  c.viaSuper = c.mode !== 'personal' && !c.myRole && isSuper_(user);          // akses karena Super Admin
  c.canAdmin = canAdminProject_(user, c);
  c.canManage = canManage_(user, c);
  c.canSeeValue = canSeeValue_(user, c);
  c.canFinance = canFinance_(user, c);
  c.team = teamOf_(c); // array [{userId, role}] untuk frontend (dihitung terakhir)
  c.affiliation = orgsOf_(c).join(',') || (String(c.affiliation || '').trim() ? NO_ORG : '');
  if (!c.canSeeValue) { c.contractValue = ''; c.rewardScheme = ''; c.rewardNote = ''; }
  return c;
}

/* ============================ PROJECTS ========================== */

function saveProject_(p, user) {
  const f = pick_(p, ['code', 'name', 'client', 'category', 'status', 'contractValue', 'currency',
    'startDate', 'endDate', 'description', 'docLink',
    'affiliation', 'partners', 'fundingSource', 'outputs', 'rewardScheme', 'rewardNote']);
  if (f.docLink) f.docLink = cleanUrl_(f.docLink);
  if (!p.id || f.affiliation !== undefined) f.affiliation = cleanAffiliation_(f.affiliation);
  const res = withLock_(function () {
    const users = readAll_('Users');
    let before = null, rec, team = null, made = [];
    if (p.id) {
      before = mustFind_('Projects', p.id);
      const role = roleIn_(user, before);
      const toTeam = before.mode === 'personal' && p.mode === 'team' && before.ownerId === user.id;
      const toPersonal = before.mode !== 'personal' && p.mode === 'personal';
      if (toPersonal) {
        // Team Lead menjadikan proyek tim sebagai proyek personal miliknya; anggota lain kehilangan akses.
        if (role !== ROLES.LEAD) throw err_('Hanya Team Lead proyek yang dapat menjadikannya proyek personal.', 'FORBIDDEN');
        Object.assign(f, { mode: 'personal', ownerId: user.id, leadId: user.id, memberIds: '', team: '' });
      } else if (role === ROLES.LEAD) {
        if (before.mode === 'team' || toTeam) {
          if (p.team !== undefined) team = cleanTeam_(p.team, users);
          if (toTeam) {
            f.mode = 'team'; // pemilik memindahkan proyek personalnya menjadi proyek tim
            team = team || [];
            if (!team.some(function (m) { return m.userId === user.id; })) team.unshift({ userId: user.id, role: ROLES.LEAD });
          }
        }
      } else if (canManage_(user, before)) {
        delete f.contractValue; delete f.currency; delete f.affiliation; // Admin / Project Officer: info dasar & dokumen saja
        if (!canFinance_(user, before)) { delete f.rewardScheme; delete f.rewardNote; }
      } else throw forbidden_();
      if (f.name === '') throw err_('Nama proyek wajib diisi.');
      if (f.affiliation !== undefined) guardAffiliation_(user, before, f.affiliation);
      f.updatedAt = now_();
    } else {
      if (!f.name) throw err_('Nama proyek wajib diisi.');
      f.mode = p.mode === 'team' ? 'team' : 'personal';
      if (f.mode === 'team') {
        team = cleanTeam_(p.team, users);
        if (!team.some(function (m) { return m.userId === user.id; })) team.unshift({ userId: user.id, role: ROLES.LEAD });
      }
    }
    if (team) {
      if (!team.some(function (m) { return m.role === ROLES.LEAD; })) throw err_('Setiap proyek tim harus punya minimal satu Team Lead.');
      made = applyInvites_(team, user);
      Object.assign(f, teamFields_(team));
    }
    if (before) rec = update_('Projects', p.id, f);
    else {
      rec = Object.assign({ status: 'Perencanaan', currency: 'IDR' }, f, {
        id: uid_('PRJ'), ownerId: user.id, createdAt: now_(), updatedAt: now_()
      });
      if (rec.mode === 'personal') { rec.leadId = user.id; rec.memberIds = ''; rec.team = ''; }
      insert_('Projects', rec);
    }
    const act = !before ? 'membuat'
      : (f.mode === 'team' && before.mode === 'personal') ? 'menjadikan proyek tim'
      : (f.mode === 'personal' && before.mode !== 'personal') ? 'menjadikan proyek personal' : 'mengubah';
    log_(user, act, 'Proyek', rec.id, rec.id, rec.name);
    return { before: before, rec: rec, made: made };
  });
  const failed = sendInvites_(res.made, user, res.rec);
  if (res.rec.mode === 'team' || (res.before && res.before.mode !== 'personal')) notifyProjectMembers_(user, res.before, res.rec, res.made);
  return projectReply_(user, res.rec, res.made, failed);
}

/** Super Admin membetulkan afiliasi proyek mana pun yang terpantau, termasuk proyek personal berafiliasi. */
function saveAffiliation_(p, user) {
  const next = cleanAffiliation_(p.affiliation);
  return withLock_(function () {
    const cur = mustFind_('Projects', p.id);
    if (!isSuper_(user) || !(isOrg_(cur) || canView_(user, cur))) throw forbidden_();
    const rec = update_('Projects', cur.id, { affiliation: next, updatedAt: now_() });
    log_(user, 'mengubah afiliasi', 'Proyek', cur.id, cur.id, cur.name + ' [' + next.replace(',', ' & ') + ']');
    return { id: rec.id, affiliation: next };
  });
}

function deleteProject_(p, user) {
  return withLock_(function () {
    const cur = mustFind_('Projects', p.id);
    if (!canAdminProject_(user, cur)) throw forbidden_();
    ['Tasks', 'Deliverables', 'Milestones', 'Timesheets', 'Finance'].forEach(function (s) {
      removeWhere_(s, function (r) { return r.projectId === cur.id; });
    });
    removeWhere_('ProjectFinance', function (r) { return r.id === cur.id; });
    removeWhere_('Projects', function (r) { return r.id === cur.id; });
    log_(user, 'menghapus', 'Proyek', cur.id, '', cur.name);
    return true;
  });
}

/* =========================== MILESTONES ========================= */

function saveMilestone_(p, user) {
  return withLock_(function () {
    const before = p.id ? mustFind_('Milestones', p.id) : null;
    const project = mustFind_('Projects', before ? before.projectId : p.projectId);
    if (!canManage_(user, project)) throw forbidden_();
    const f = pick_(p, ['name', 'dueDate', 'weight', 'status']);
    let rec;
    if (before) {
      f.updatedAt = now_();
      rec = update_('Milestones', before.id, f);
    } else {
      if (!f.name) throw err_('Nama milestone wajib diisi.');
      rec = Object.assign({ status: 'Belum Mulai', weight: '0' }, f, {
        id: uid_('MS'), projectId: project.id, createdAt: now_(), updatedAt: now_()
      });
      insert_('Milestones', rec);
    }
    log_(user, before ? 'mengubah' : 'membuat', 'Milestone', rec.id, project.id, rec.name + ' [' + rec.status + ']');
    return rec;
  });
}

function deleteMilestone_(p, user) {
  return withLock_(function () {
    const cur = mustFind_('Milestones', p.id);
    if (!canManage_(user, mustFind_('Projects', cur.projectId))) throw forbidden_();
    readAll_('Deliverables').filter(function (d) { return d.milestoneId === cur.id; })
      .forEach(function (d) { update_('Deliverables', d.id, { milestoneId: '' }); });
    removeWhere_('Milestones', function (r) { return r.id === cur.id; });
    log_(user, 'menghapus', 'Milestone', cur.id, cur.projectId, cur.name);
    return true;
  });
}

/* ========================== DELIVERABLES ======================== */

function saveDeliverable_(p, user) {
  const res = withLock_(function () {
    const before = p.id ? mustFind_('Deliverables', p.id) : null;
    const project = mustFind_('Projects', before ? before.projectId : p.projectId);
    if (!canView_(user, project)) throw forbidden_();
    let f;
    if (canManage_(user, project)) f = pick_(p, ['name', 'milestoneId', 'picId', 'dueDate', 'status', 'link']);
    else if (before && before.picId === user.id) f = pick_(p, ['status', 'link']);
    else throw forbidden_();
    let rec;
    if (before) {
      f.updatedAt = now_();
      rec = update_('Deliverables', before.id, f);
    } else {
      if (!f.name) throw err_('Nama deliverable wajib diisi.');
      rec = Object.assign({ status: 'Belum Mulai' }, f, {
        id: uid_('DLV'), projectId: project.id, createdAt: now_(), updatedAt: now_()
      });
      insert_('Deliverables', rec);
    }
    log_(user, before ? 'mengubah' : 'membuat', 'Deliverable', rec.id, project.id, rec.name + ' [' + rec.status + ']');
    return { before: before, rec: rec, project: project };
  });
  notifyAssignee_(user, res.before ? res.before.picId : '', res.rec.picId, 'Deliverable', res.rec.name, res.project, res.rec.dueDate);
  notifyDone_(user, res.before, res.rec, 'Deliverable', res.rec.name, res.project);
  return res.rec;
}

function deleteDeliverable_(p, user) {
  return withLock_(function () {
    const cur = mustFind_('Deliverables', p.id);
    if (!canManage_(user, mustFind_('Projects', cur.projectId))) throw forbidden_();
    removeWhere_('Deliverables', function (r) { return r.id === cur.id; });
    readAll_('Tasks').filter(function (t) { return t.deliverableId === cur.id; })
      .forEach(function (t) { update_('Tasks', t.id, { deliverableId: '' }); }); // tugas tetap ada, tautan dilepas
    log_(user, 'menghapus', 'Deliverable', cur.id, cur.projectId, cur.name);
    return true;
  });
}

function cleanUrl_(u) {
  u = String(u || '').trim();
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = 'https://' + u;
  if (!/^https?:\/\/[^\s]+\.[^\s]+/i.test(u)) throw err_('Tautan dokumen tidak valid.');
  return u;
}

/** Seluruh riwayat aktivitas (maks. 500 terbaru) untuk proyek yang bisa dilihat user. */
function activityLog_(p, user) {
  const ids = {}, rewards = {};
  readAll_('Projects').forEach(function (x) {
    if (canView_(user, x)) ids[x.id] = true;
    if (canSeeValue_(user, x)) rewards[x.id] = true;
  });
  const pid = p.projectId ? String(p.projectId) : '';
  return readAll_('ActivityLog').filter(function (a) {
    if (!logVisible_(a, rewards)) return false;
    if (pid) return a.projectId === pid && ids[pid];
    return ids[a.projectId] || (!a.projectId && a.userId === user.id);
  }).slice(-500).reverse();
}

/* ============================= TASKS ============================ */

function saveTask_(p, user) {
  const res = withLock_(function () {
    const before = p.id ? mustFind_('Tasks', p.id) : null;
    let project = mustFind_('Projects', before ? before.projectId : p.projectId);
    if (!canView_(user, project)) throw forbidden_();
    const manage = canManage_(user, project);
    let f;
    if (manage) f = pick_(p, ['title', 'assigneeId', 'priority', 'status', 'dueDate', 'description', 'deliverableId']);
    else if (!before) { // anggota tim boleh membuat tugas untuk dirinya sendiri
      f = pick_(p, ['title', 'priority', 'status', 'dueDate', 'description', 'deliverableId']);
      f.assigneeId = user.id;
    } else if (before.assigneeId === user.id) f = pick_(p, ['status', 'description']);
    else throw forbidden_();
    // Memindahkan tugas ke proyek lain: harus pengelola di kedua proyek.
    if (before && manage && p.projectId && String(p.projectId) !== before.projectId) {
      const target = mustFind_('Projects', p.projectId);
      if (!canManage_(user, target)) throw err_('Anda tidak dapat memindahkan tugas ke proyek tersebut.', 'FORBIDDEN');
      project = target; f.projectId = target.id;
      if (f.deliverableId === undefined) f.deliverableId = '';
      if (f.assigneeId && !canView_(findById_('Users', f.assigneeId) || {}, target) && teamOf_(target).length) f.assigneeId = '';
    }
    if (f.deliverableId) {
      const dl = findById_('Deliverables', f.deliverableId);
      if (!dl || dl.projectId !== project.id) throw err_('Deliverable yang dipilih bukan bagian dari proyek ini.');
    }
    let rec;
    if (before) {
      f.updatedAt = now_();
      rec = update_('Tasks', before.id, f);
    } else {
      if (!f.title) throw err_('Judul tugas wajib diisi.');
      rec = Object.assign({ status: 'Belum Mulai', priority: 'Sedang' }, f, {
        id: uid_('TSK'), projectId: project.id, createdAt: now_(), updatedAt: now_()
      });
      insert_('Tasks', rec);
    }
    log_(user, before ? 'mengubah' : 'membuat', 'Tugas', rec.id, project.id, rec.title + ' [' + rec.status + ']');
    return { before: before, rec: rec, project: project };
  });
  notifyAssignee_(user, res.before ? res.before.assigneeId : '', res.rec.assigneeId, 'Tugas', res.rec.title, res.project, res.rec.dueDate);
  notifyDone_(user, res.before, res.rec, 'Tugas', res.rec.title, res.project);
  return res.rec;
}

function deleteTask_(p, user) {
  return withLock_(function () {
    const cur = mustFind_('Tasks', p.id);
    if (!canManage_(user, mustFind_('Projects', cur.projectId))) throw forbidden_();
    removeWhere_('Tasks', function (r) { return r.id === cur.id; });
    log_(user, 'menghapus', 'Tugas', cur.id, cur.projectId, cur.title);
    return true;
  });
}

/* =========================== TIMESHEET ========================== */

/** Setiap orang mencatat jam kerjanya sendiri pada proyek yang bisa ia lihat. */
function saveTimesheet_(p, user) {
  return withLock_(function () {
    const before = p.id ? mustFind_('Timesheets', p.id) : null;
    if (before && before.userId !== user.id) throw err_('Anda hanya dapat mengubah timesheet milik sendiri.', 'FORBIDDEN');
    const f = pick_(p, ['projectId', 'taskId', 'date', 'hours', 'note']);
    const project = mustFind_('Projects', f.projectId || (before && before.projectId));
    if (!canView_(user, project)) throw forbidden_();
    const date = f.date !== undefined ? f.date : before && before.date;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(date || ''))) throw err_('Tanggal timesheet tidak valid.');
    const hours = Number(f.hours !== undefined ? f.hours : before && before.hours);
    if (!(hours > 0 && hours <= 24)) throw err_('Jumlah jam harus antara 0 dan 24.');
    f.hours = String(Math.round(hours * 100) / 100);
    if (f.taskId) {
      const t = findById_('Tasks', f.taskId);
      if (!t || t.projectId !== project.id) f.taskId = '';
    }
    if (before) { f.updatedAt = now_(); return update_('Timesheets', before.id, f); }
    const rec = Object.assign({ taskId: '', note: '' }, f, { id: uid_('TS'), userId: user.id, projectId: project.id, createdAt: now_(), updatedAt: now_() });
    insert_('Timesheets', rec);
    return rec;
  });
}

function deleteTimesheet_(p, user) {
  return withLock_(function () {
    const cur = mustFind_('Timesheets', p.id);
    if (cur.userId !== user.id) throw err_('Anda hanya dapat menghapus timesheet milik sendiri.', 'FORBIDDEN');
    removeWhere_('Timesheets', function (r) { return r.id === cur.id; });
    return true;
  });
}

/* ============================ KEUANGAN ========================== */
/* Diubah oleh FINANCE_ROLES, dilihat oleh REWARD_ROLES dan Manajemen (orgData_). Setiap orang melihat
 * honornya sendiri (myRewards_). Nominal tidak dicatat di ActivityLog. */

const FIN_NUM = ['rate', 'qty', 'taxPct', 'instFeePct', 'donationPct', 'otherDeduction', 'paidAmount'];
const PAY_STATUS = ['Belum dibayar', 'Dibayar sebagian', 'Lunas'];

function saveFinance_(p, user) {
  return withLock_(function () {
    const before = p.id ? mustFind_('Finance', p.id) : null;
    const project = mustFind_('Projects', before ? before.projectId : p.projectId);
    if (!canFinance_(user, project)) throw err_('Keuangan hanya dapat dikelola Team Lead atau Admin proyek.', 'FORBIDDEN');
    const f = pick_(p, ['userId', 'name', 'position', 'basis', 'note', 'nonCash', 'payStatus', 'payDate'].concat(FIN_NUM));
    if (f.payStatus && PAY_STATUS.indexOf(f.payStatus) < 0) throw err_('Status pembayaran tidak valid.');
    if (f.payDate && !/^\d{4}-\d{2}-\d{2}$/.test(f.payDate)) throw err_('Tanggal pembayaran tidak valid.');
    FIN_NUM.forEach(function (k) {
      if (f[k] === undefined || f[k] === '') return;
      const n = Number(String(f[k]).replace(',', '.'));
      if (isNaN(n) || n < 0) throw err_('Nilai "' + k + '" harus angka positif.');
      if (/Pct$/.test(k) && n > 100) throw err_('Persentase tidak boleh lebih dari 100%.');
      f[k] = String(n);
    });
    if (f.userId) {
      const u = findById_('Users', f.userId);
      if (!u) throw err_('Personel tidak dikenal.');
      f.name = u.name;
    }
    if (!before && !f.name) throw err_('Pilih personel atau isi nama personel eksternal.');
    f.updatedAt = now_(); f.updatedBy = user.id;
    let rec;
    if (before) rec = update_('Finance', before.id, f);
    else {
      rec = Object.assign({ basis: 'Paket', qty: '1', taxPct: '0', instFeePct: '0', donationPct: '0', otherDeduction: '0', payStatus: PAY_STATUS[0], paidAmount: '0' }, f,
        { id: uid_('FIN'), projectId: project.id, createdAt: now_() });
      insert_('Finance', rec);
    }
    log_(user, before ? 'mengubah' : 'menambah', 'Keuangan personel', rec.id, project.id, rec.name);
    return rec;
  });
}

function deleteFinance_(p, user) {
  return withLock_(function () {
    const cur = mustFind_('Finance', p.id);
    if (!canFinance_(user, mustFind_('Projects', cur.projectId))) throw forbidden_();
    removeWhere_('Finance', function (r) { return r.id === cur.id; });
    log_(user, 'menghapus', 'Keuangan personel', cur.id, cur.projectId, cur.name);
    return true;
  });
}

function saveProjectFinance_(p, user) {
  return withLock_(function () {
    const project = mustFind_('Projects', p.projectId);
    if (!canFinance_(user, project)) throw err_('Keuangan hanya dapat dikelola Team Lead atau Admin proyek.', 'FORBIDDEN');
    const f = pick_(p, ['instFeePct', 'contractTaxPct', 'otherCosts', 'defaultTaxPct', 'defaultInstFeePct', 'defaultDonationPct', 'note']);
    Object.keys(f).forEach(function (k) {
      if (k === 'note' || f[k] === '') return;
      const n = Number(String(f[k]).replace(',', '.'));
      if (isNaN(n) || n < 0 || (/Pct$/.test(k) && n > 100)) throw err_('Nilai "' + k + '" tidak valid.');
      f[k] = String(n);
    });
    f.updatedAt = now_(); f.updatedBy = user.id;
    const rec = findById_('ProjectFinance', project.id)
      ? update_('ProjectFinance', project.id, f)
      : insert_('ProjectFinance', Object.assign({ id: project.id }, f));
    log_(user, 'mengubah', 'Pengaturan keuangan', project.id, project.id, project.name);
    return rec;
  });
}

/* ============================= USERS ============================ */

function saveUser_(p, user) {
  requireAdmin_(user);
  const f = pick_(p, ['name', 'email', 'role', 'active']);
  if (f.role && ACCOUNT_TYPES.indexOf(f.role) < 0) throw err_('Jenis akun tidak valid.');
  const iAmSuper = isSuper_(user);
  if ((f.role === ACCOUNT.SUPER || f.role === ACCOUNT.MGMT) && !iAmSuper) throw err_('Hanya Super Admin yang dapat menunjuk Super Admin atau Manajemen.', 'FORBIDDEN');
  if (f.email !== undefined) f.email = f.email.trim().toLowerCase();
  const res = withLock_(function () {
    const all = readAll_('Users');
    if (f.email && all.some(function (u) { return u.email.toLowerCase() === f.email && u.id !== p.id; })) {
      throw err_('Email sudah terdaftar.');
    }
    if (p.id) {
      const before = mustFind_('Users', p.id);
      if (p.id === user.id && (f.active === 'no' || (f.role && f.role !== accountType_(user)))) {
        throw err_('Anda tidak dapat menonaktifkan akun sendiri atau mengubah jenis akun Anda sendiri.');
      }
      if (isProtected_(before) && !iAmSuper) throw err_('Akun Super Admin dan Manajemen hanya dapat diubah oleh Super Admin.', 'FORBIDDEN');
      if (String(before.email).toLowerCase() === ownerEmail_() && ((f.role && f.role !== ACCOUNT.SUPER) || f.active === 'no')) {
        throw err_('Akun pemilik aplikasi selalu Super Admin dan tidak dapat dinonaktifkan.');
      }
      if (f.role === ACCOUNT.SUPER && before.role === 'Director') delete f.role; // nilai lama sudah setara
      if (f.active && ['yes', 'no'].indexOf(f.active) < 0) throw err_('Status akun tidak valid.');
      return { rec: update_('Users', p.id, f), approved: before.active === 'pending' && f.active === 'yes' };
    }
    if (!f.name || !f.email) throw err_('Nama dan email wajib diisi.');
    const temp = randomPassword_();
    return { rec: createUser_(f, temp), temp: temp };
  });
  if (res.temp) sendWelcome_(res.rec, res.temp);
  if (res.approved) {
    sendMail_(res.rec.email, 'Akun Anda telah disetujui', 'Akun Anda sudah aktif',
      '<p>Halo ' + esc_(res.rec.name) + ',</p><p>' + esc_(user.name) + ' telah menyetujui pendaftaran Anda' +
      (accountType_(res.rec) !== ACCOUNT.MEMBER ? ' sebagai <b>' + esc_(accountLabel_(res.rec)) + '</b>' : '') + '. Sekarang Anda dapat masuk menggunakan email dan password yang Anda buat saat mendaftar.</p>' +
      '<p>Role Anda (' + PROJECT_ROLES.join(', ') + ') ditentukan per proyek oleh Team Lead proyek tersebut. Anda juga bisa membuat proyek sendiri.</p>');
  }
  return publicUser_(res.rec);
}

function resetPassword_(p, user) {
  requireAdmin_(user);
  const temp = randomPassword_();
  const rec = withLock_(function () {
    const target = mustFind_('Users', p.id);
    if (isProtected_(target) && !isSuper_(user)) throw err_('Password akun Super Admin dan Manajemen hanya dapat direset oleh Super Admin.', 'FORBIDDEN');
    const salt = Utilities.getUuid();
    return update_('Users', p.id, { salt: salt, passwordHash: hash_(temp, salt), mustChange: 'yes' });
  });
  sendMail_(rec.email, 'Password Anda telah direset', 'Password direset',
    '<p>Halo ' + esc_(rec.name) + ',</p><p>Admin telah mereset password Anda. Password sementara:</p>' +
    '<p style="font-size:20px;font-weight:bold;letter-spacing:1px">' + esc_(temp) + '</p>' +
    '<p>Silakan login dan segera ganti password Anda.</p>');
  return true;
}

function createUser_(f, temp) {
  const salt = Utilities.getUuid();
  const rec = {
    id: uid_('USR'), name: f.name, email: String(f.email).toLowerCase(), role: f.role || ACCOUNT.MEMBER,
    active: 'yes', passwordHash: hash_(temp, salt), salt: salt, mustChange: 'yes', createdAt: now_()
  };
  insert_('Users', rec);
  return rec;
}

/* ========================= NOTIFICATIONS ======================== */

function sendWelcome_(u, temp, inv) {
  return sendMail_(u.email, inv ? 'Undangan ke proyek: ' + inv.project.name : 'Akun Anda telah dibuat', inv ? 'Anda diundang ke sebuah proyek' : 'Selamat datang di ' + CONFIG.APP_NAME,
    '<p>Halo ' + esc_(u.name) + ',</p>' + (inv ? '<p>' + esc_(inv.actor.name) + ' mengundang Anda bergabung di proyek <b>' + esc_(inv.project.name) + '</b> sebagai <b>' + esc_(inv.role) + '</b>.</p>' : '') + '<p>Akun Anda telah dibuat' + (accountType_(u) !== ACCOUNT.MEMBER ? ' sebagai <b>' + esc_(accountLabel_(u)) + '</b>' : '') + '. Role Anda di tiap proyek ditentukan oleh Team Lead proyek.</p>' +
    '<table style="border-collapse:collapse"><tr><td style="padding:4px 12px 4px 0;color:#6b7280">Email</td><td><b>' + esc_(u.email) + '</b></td></tr>' +
    '<tr><td style="padding:4px 12px 4px 0;color:#6b7280">Password sementara</td><td><b style="font-size:18px;letter-spacing:1px">' + esc_(temp) + '</b></td></tr></table>' +
    '<p>Anda akan diminta mengganti password saat login pertama.</p>');
}

function notifyAdminsNewUser_(u) {
  readAll_('Users').filter(function (d) { return isAdmin_(d) && d.active === 'yes'; }).forEach(function (d) {
    sendMail_(d.email, 'Pendaftar baru: ' + u.name, 'Pendaftar baru menunggu persetujuan',
      '<p>Seseorang telah mendaftar dan memverifikasi emailnya:</p>' +
      itemTable_([['Nama', u.name], ['Email', u.email], ['Waktu', u.createdAt]]) +
      '<p>Buka menu <b>Tim &amp; Akses</b> untuk menyetujui atau menolak pendaftaran.</p>');
  });
}

/** Email ke anggota yang baru ditambahkan atau yang role-nya berubah di sebuah proyek. */
function notifyProjectMembers_(actor, before, rec, invited) {
  const skip = (invited || []).filter(function (x) { return x.temp; }).map(function (x) { return x.rec.id; }); // sudah menerima email undangan
  const old = before && before.mode !== 'personal' ? teamOf_(before) : [];
  const now = rec.mode === 'personal' ? [] : teamOf_(rec);
  old.forEach(function (o) {
    if (o.userId === actor.id || now.some(function (m) { return m.userId === o.userId; })) return;
    const u = findById_('Users', o.userId);
    if (!u || u.active !== 'yes') return;
    sendMail_(u.email, 'Akses proyek berakhir: ' + rec.name, 'Anda tidak lagi menjadi anggota proyek',
      '<p>Halo ' + esc_(u.name) + ',</p><p>' + esc_(actor.name) +
      (rec.mode === 'personal' ? ' menjadikan proyek berikut sebagai <b>proyek personal</b> miliknya.'
        : ' mengeluarkan Anda dari susunan tim proyek berikut.') + '</p>' +
      itemTable_([['Proyek', rec.name], ['Role Anda sebelumnya', o.role]]));
  });
  now.forEach(function (m) {
    if (m.userId === actor.id || skip.indexOf(m.userId) >= 0) return;
    const prev = old.find(function (o) { return o.userId === m.userId; });
    if (prev && prev.role === m.role) return;
    const u = findById_('Users', m.userId);
    if (!u || u.active !== 'yes') return;
    sendMail_(u.email, (prev ? 'Role Anda diubah: ' : 'Anda ditambahkan ke proyek: ') + rec.name,
      prev ? 'Role Anda di proyek berubah' : 'Proyek baru untuk Anda',
      '<p>Halo ' + esc_(u.name) + ',</p><p>' + esc_(actor.name) + (prev ? ' mengubah role Anda' : ' menambahkan Anda') +
      ' di proyek berikut sebagai <b>' + esc_(m.role) + '</b>:</p>' +
      itemTable_([['Proyek', rec.name], ['Kode', rec.code], ['Klien', rec.client],
        ['Periode', fmtDate_(rec.startDate) + ' – ' + fmtDate_(rec.endDate)]]));
  });
}

/** Penanggung jawab proyek: semua Team Lead. */
function projectLeads_(p) {
  return teamOf_(p).filter(function (m) { return m.role === ROLES.LEAD; }).map(function (m) { return m.userId; });
}

function notifyAssignee_(actor, oldId, newId, type, name, project, due) {
  if (!newId || newId === oldId || newId === actor.id) return;
  const u = findById_('Users', newId);
  if (!u || u.active !== 'yes') return;
  sendMail_(u.email, type + ' baru: ' + name, 'Anda mendapat ' + type.toLowerCase() + ' baru',
    '<p>Halo ' + esc_(u.name) + ',</p><p>' + esc_(actor.name) + ' menugaskan ' + type.toLowerCase() + ' berikut kepada Anda:</p>' +
    itemTable_([[type, name], ['Proyek', project.name], ['Tenggat', fmtDate_(due)]]));
}

function notifyDone_(actor, before, rec, type, name, project) {
  if (project.mode !== 'team' || rec.status !== 'Selesai' || (before && before.status === 'Selesai')) return;
  projectLeads_(project).forEach(function (id) {
    if (id === actor.id) return;
    const lead = findById_('Users', id);
    if (!lead || lead.active !== 'yes') return;
    sendMail_(lead.email, type + ' selesai: ' + name, type + ' telah diselesaikan',
      '<p>' + esc_(actor.name) + ' menandai ' + type.toLowerCase() + ' berikut sebagai <b>Selesai</b>:</p>' +
      itemTable_([[type, name], ['Proyek', project.name]]));
  });
}

/** Trigger harian: ringkasan tenggat per orang (satu email per orang). */
function dailyReminders() {
  const today = today_();
  const users = indexBy_(readAll_('Users').filter(function (u) { return u.active === 'yes'; }), 'id');
  const projects = indexBy_(readAll_('Projects').filter(function (p) { return CLOSED.indexOf(p.status) < 0; }), 'id');
  const bucket = {};
  function consider(type, rec, title, uid) {
    const pr = projects[rec.projectId];
    if (!pr || !uid || !users[uid] || !rec.dueDate || CLOSED.indexOf(rec.status) >= 0) return;
    const d = daysBetween_(today, rec.dueDate);
    if (d < 0 || CONFIG.REMINDER_DAYS.indexOf(d) >= 0) {
      (bucket[uid] = bucket[uid] || []).push({ type: type, title: title, project: pr.name, due: rec.dueDate, days: d });
    }
  }
  readAll_('Tasks').forEach(function (t) { consider('Tugas', t, t.title, t.assigneeId); });
  readAll_('Deliverables').forEach(function (x) { consider('Deliverable', x, x.name, x.picId); });
  readAll_('Milestones').forEach(function (m) {
    const pr = projects[m.projectId];
    if (pr) projectLeads_(pr).forEach(function (id) { consider('Milestone', m, m.name, id); });
  });
  Object.keys(projects).forEach(function (id) {
    const pr = projects[id];
    teamOf_(pr).filter(function (m) { return m.role === ROLES.LEAD; }).forEach(function (m) {
      consider('Akhir proyek', { projectId: id, dueDate: pr.endDate, status: pr.status }, pr.name, m.userId);
    });
  });
  Object.keys(bucket).forEach(function (uid) {
    const items = bucket[uid].sort(function (a, b) { return a.days - b.days; });
    const late = items.filter(function (i) { return i.days < 0; }).length;
    const rows = items.map(function (i) {
      const label = i.days < 0 ? '<span style="color:#dc2626">Terlambat ' + (-i.days) + ' hari</span>'
        : i.days === 0 ? '<span style="color:#d97706">Hari ini</span>' : i.days + ' hari lagi';
      return '<tr><td style="padding:6px;border-bottom:1px solid #eee">' + esc_(i.type) + '</td>' +
        '<td style="padding:6px;border-bottom:1px solid #eee"><b>' + esc_(i.title) + '</b><br><span style="color:#6b7280;font-size:12px">' + esc_(i.project) + '</span></td>' +
        '<td style="padding:6px;border-bottom:1px solid #eee;white-space:nowrap">' + fmtDate_(i.due) + '<br><span style="font-size:12px">' + label + '</span></td></tr>';
    }).join('');
    sendMail_(users[uid].email,
      'Pengingat tenggat: ' + items.length + ' item' + (late ? ' (' + late + ' terlambat)' : ''),
      'Pengingat tenggat Anda',
      '<p>Halo ' + esc_(users[uid].name) + ', berikut item yang mendekati atau melewati tenggat:</p>' +
      '<table style="border-collapse:collapse;width:100%;font-size:14px">' + rows + '</table>');
  });
}

/** Trigger mingguan (Senin): Team Lead → proyek tim yang ia pimpin; Manajemen → semua proyek berafiliasi; Super Admin → semua proyek tim. */
function weeklyDigest() {
  const today = today_();
  const users = indexBy_(readAll_('Users').filter(function (u) { return u.active === 'yes'; }), 'id');
  const active = readAll_('Projects').filter(function (p) { return CLOSED.indexOf(p.status) < 0; });
  const projects = active.filter(function (p) { return p.mode !== 'personal'; });
  const ms = readAll_('Milestones'), ts = readAll_('Tasks');
  const byLead = {};
  projects.forEach(function (p) {
    teamOf_(p).forEach(function (m) {
      if (m.role === ROLES.LEAD && users[m.userId]) (byLead[m.userId] = byLead[m.userId] || []).push(p);
    });
  });
  // Super Admin menerima ringkasan SELURUH proyek tim organisasi
  Object.keys(users).filter(function (id) { return isSuper_(users[id]); }).forEach(function (id) { byLead[id] = projects.slice(); });
  // Manajemen menerima ringkasan semua proyek berafiliasi + proyek tim yang ia pimpin sendiri
  Object.keys(users).filter(function (id) { return !isSuper_(users[id]) && isMgmt_(users[id]); }).forEach(function (id) {
    const own = byLead[id] || [];
    const list = active.filter(function (p) { return isOrg_(p) || own.some(function (o) { return o.id === p.id; }); });
    if (list.length) byLead[id] = list;
  });
  Object.keys(byLead).forEach(function (uid) {
    const list = byLead[uid];
    let total = 0, late = 0;
    const rows = list.map(function (p) {
      total += Number(p.contractValue) || 0;
      const pm = ms.filter(function (m) { return m.projectId === p.id; });
      const lateMs = pm.filter(function (m) { return m.dueDate && CLOSED.indexOf(m.status) < 0 && daysBetween_(today, m.dueDate) < 0; }).length;
      late += lateMs;
      return '<tr><td style="padding:6px;border-bottom:1px solid #eee"><b>' + esc_(p.name) + '</b><br><span style="color:#6b7280;font-size:12px">' + esc_(p.client) + '</span></td>' +
        '<td style="padding:6px;border-bottom:1px solid #eee">' + esc_(p.status) + '</td>' +
        '<td style="padding:6px;border-bottom:1px solid #eee">' + progress_(p.id, ms, ts) + '%</td>' +
        '<td style="padding:6px;border-bottom:1px solid #eee;text-align:right">' + fmtMoney_(p.contractValue, p.currency) + '</td>' +
        '<td style="padding:6px;border-bottom:1px solid #eee;color:' + (lateMs ? '#dc2626' : '#059669') + '">' + lateMs + '</td></tr>';
    }).join('');
    const html = '<p>' + (isSuper_(users[uid]) ? 'Ringkasan seluruh proyek tim organisasi (Anda Super Admin)' : isMgmt_(users[uid]) ? 'Ringkasan semua proyek berafiliasi ' + ORGS.join(' & ') + ' (Anda Manajemen)' : 'Ringkasan proyek tim tempat Anda menjadi Team Lead') + ', per ' + fmtDate_(today) + ':</p>' +
      '<p><b>' + list.length + '</b> proyek aktif · Nilai kontrak <b>' + fmtMoney_(total, 'IDR') + '</b> · <b>' + late + '</b> milestone terlambat</p>' +
      '<table style="border-collapse:collapse;width:100%;font-size:13px"><tr style="background:#f3f4f6"><th style="padding:6px;text-align:left">Proyek</th><th style="padding:6px;text-align:left">Status</th><th style="padding:6px;text-align:left">Progres</th><th style="padding:6px;text-align:right">Nilai</th><th style="padding:6px;text-align:left">Terlambat</th></tr>' +
      rows + '</table>';
    sendMail_(users[uid].email, 'Ringkasan mingguan proyek', 'Ringkasan mingguan', html);
  });
}

function progress_(pid, ms, ts) {
  const pm = ms.filter(function (m) { return m.projectId === pid; });
  if (pm.length) {
    const w = pm.reduce(function (a, m) { return a + (Number(m.weight) || 0); }, 0);
    const done = pm.filter(function (m) { return m.status === 'Selesai'; });
    if (w > 0) return Math.round(done.reduce(function (a, m) { return a + (Number(m.weight) || 0); }, 0) / w * 100);
    return Math.round(done.length / pm.length * 100);
  }
  const pt = ts.filter(function (t) { return t.projectId === pid; });
  if (!pt.length) return 0;
  return Math.round(pt.filter(function (t) { return t.status === 'Selesai'; }).length / pt.length * 100);
}

function sendMail_(to, subject, title, bodyHtml, critical) {
  if (!to) return false;
  try {
    MailApp.sendEmail({
      to: to,
      subject: '[' + CONFIG.APP_NAME + '] ' + subject,
      htmlBody: emailLayout_(title, bodyHtml),
      name: CONFIG.APP_NAME
    });
    return true;
  } catch (e) {
    console.error('Gagal kirim email ke ' + to + ': ' + e);
    if (critical) throw err_('Email tidak dapat dikirim saat ini. Coba lagi beberapa saat lagi.');
    return false;
  }
}

function emailLayout_(title, body) {
  return '<div style="font-family:Arial,Helvetica,sans-serif;max-width:620px;margin:auto;color:#111827">' +
    '<div style="background:#4f46e5;color:#fff;padding:14px 20px;border-radius:10px 10px 0 0;font-weight:bold;font-size:16px">' + esc_(CONFIG.APP_NAME) + '</div>' +
    '<div style="border:1px solid #e5e7eb;border-top:0;padding:20px;border-radius:0 0 10px 10px">' +
    '<h2 style="margin:0 0 12px;font-size:18px">' + esc_(title) + '</h2>' + body +
    '<p style="margin-top:24px"><a href="' + CONFIG.APP_URL + '" style="background:#4f46e5;color:#fff;padding:10px 16px;border-radius:8px;text-decoration:none;display:inline-block">Buka ' + esc_(CONFIG.APP_NAME) + '</a></p>' +
    '</div><p style="font-size:12px;color:#6b7280;text-align:center">Email otomatis — mohon tidak dibalas.</p></div>';
}

function itemTable_(rows) {
  return '<table style="border-collapse:collapse;font-size:14px">' + rows.filter(function (r) { return r[1]; }).map(function (r) {
    return '<tr><td style="padding:4px 14px 4px 0;color:#6b7280">' + esc_(r[0]) + '</td><td><b>' + esc_(r[1]) + '</b></td></tr>';
  }).join('') + '</table>';
}

/* ============================ DATABASE ========================== */

let MEMO_ = {};

function ss_() {
  return CONFIG.SPREADSHEET_ID ? SpreadsheetApp.openById(CONFIG.SPREADSHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
}

function sheet_(name) {
  const ss = ss_();
  let sh = ss.getSheetByName(name);
  if (!sh && SCHEMA[name] && name !== 'Users') {
    // sheet baru (mis. Timesheets/Finance) dibuat otomatis, tanpa perlu menjalankan setup() lagi
    sh = ss.insertSheet(name);
    const h = SCHEMA[name];
    sh.getRange(1, 1, Math.max(sh.getMaxRows(), 2), h.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, h.length).setValues([h]).setFontWeight('bold').setBackground('#1f2937').setFontColor('#ffffff');
    sh.setFrozenRows(1);
  }
  if (!sh) throw err_('Sheet "' + name + '" belum ada. Jalankan setup() terlebih dahulu.');
  return sh;
}

function cell_(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) {
    const hasTime = v.getHours() || v.getMinutes();
    return Utilities.formatDate(v, CONFIG.TIMEZONE, hasTime ? 'yyyy-MM-dd HH:mm' : 'yyyy-MM-dd');
  }
  return String(v);
}

function safe_(v) {
  const s = v === undefined || v === null ? '' : String(v);
  return s.charAt(0) === '=' ? "'" + s : s; // cegah formula injection
}

/** Menambahkan kolom baru (mis. 'team') ke sheet lama tanpa perlu menjalankan setup() lagi. */
function ensureHeaders_(name, sh) {
  const want = SCHEMA[name];
  if (!want || MEMO_['__hdr_' + name]) return;
  const max = sh.getMaxColumns();
  if (max < want.length) sh.insertColumnsAfter(max, want.length - max); // sheet lama yang kolom kosongnya sudah dihapus
  const have = sh.getRange(1, 1, 1, want.length).getValues()[0].map(String);
  if (have.join('|') !== want.join('|')) {
    want.forEach(function (h, i) {
      if (have[i] === '') sh.getRange(1, i + 1, 1, 1).setValues([[h]]);
      else if (have[i] !== h) throw err_('Urutan kolom sheet "' + name + '" tidak sesuai. Kolom ' + (i + 1) + ' seharusnya "' + h + '" tetapi berisi "' + have[i] + '".');
    });
  }
  MEMO_['__hdr_' + name] = true;
}

const ID_PREFIX = { Projects: 'PRJ', Milestones: 'MS', Deliverables: 'DLV', Tasks: 'TSK', Timesheets: 'TS', Finance: 'FIN' };

function readAll_(name) {
  if (!MEMO_[name]) {
    const sh = sheet_(name);
    ensureHeaders_(name, sh);
    const values = sh.getDataRange().getValues();
    const headers = (values.shift() || []).map(String);
    if (ID_PREFIX[name]) repairRows_(name, sh, headers, values);
    MEMO_[name] = values.filter(function (r) { return String(r[0]) !== ''; }).map(function (r) {
      const o = {};
      headers.forEach(function (h, i) { o[h] = cell_(r[i]); });
      return o;
    });
  }
  return MEMO_[name].map(function (r) { return Object.assign({}, r); });
}

/**
 * Baris yang diketik manual di Sheets tanpa kolom id akan diberi id otomatis
 * (dan nilai default untuk mode/status), supaya tetap muncul di aplikasi.
 */
function repairRows_(name, sh, headers, values) {
  const idCol = headers.indexOf('id');
  if (idCol !== 0) return;
  const defaults = { mode: 'team', status: name === 'Projects' ? 'Perencanaan' : 'Belum Mulai', currency: 'IDR', createdAt: now_() };
  values.forEach(function (r, i) {
    if (String(r[0]) !== '' || !r.some(function (v) { return String(v).trim() !== ''; })) return;
    r[0] = uid_(ID_PREFIX[name]);
    headers.forEach(function (h, j) { if (String(r[j]) === '' && defaults[h] && (h !== 'mode' || name === 'Projects')) r[j] = defaults[h]; });
    sh.getRange(i + 2, 1, 1, headers.length).setNumberFormat('@').setValues([r.map(cell_)]);
  });
}

function findById_(name, id) {
  if (!id) return null;
  return readAll_(name).find(function (r) { return r.id === String(id); }) || null;
}

function mustFind_(name, id) {
  const r = findById_(name, id);
  if (!r) throw err_('Data tidak ditemukan (' + name + ').');
  return r;
}

function insert_(name, obj) {
  const sh = sheet_(name);
  const headers = SCHEMA[name];
  const row = sh.getLastRow() + 1;
  sh.getRange(row, 1, 1, headers.length).setNumberFormat('@')
    .setValues([headers.map(function (h) { return safe_(obj[h]); })]);
  delete MEMO_[name];
  return obj;
}

function rowIndex_(name, id) {
  const sh = sheet_(name);
  const last = sh.getLastRow();
  if (last < 2) return -1;
  const ids = sh.getRange(2, 1, last - 1, 1).getValues();
  for (let i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return -1;
}

function update_(name, id, patch) {
  const sh = sheet_(name);
  const headers = SCHEMA[name];
  const r = rowIndex_(name, id);
  if (r < 0) throw err_('Data tidak ditemukan.');
  const cur = sh.getRange(r, 1, 1, headers.length).getValues()[0].map(cell_);
  const obj = {};
  headers.forEach(function (h, i) { obj[h] = patch[h] !== undefined ? String(patch[h]) : cur[i]; });
  obj[headers[0]] = cur[0]; // id tidak boleh berubah
  sh.getRange(r, 1, 1, headers.length).setNumberFormat('@')
    .setValues([headers.map(function (h) { return safe_(obj[h]); })]);
  delete MEMO_[name];
  return obj;
}

function removeWhere_(name, pred) {
  const sh = sheet_(name);
  const values = sh.getDataRange().getValues();
  const headers = values[0];
  for (let i = values.length - 1; i >= 1; i--) {
    if (String(values[i][0]) === '') continue;
    const o = {};
    headers.forEach(function (h, j) { o[h] = cell_(values[i][j]); });
    if (pred(o)) sh.deleteRow(i + 1);
  }
  delete MEMO_[name];
}

function log_(user, action, entity, entityId, projectId, detail) {
  insert_('ActivityLog', {
    timestamp: now_(), userId: user.id, action: action, entity: entity,
    entityId: entityId, projectId: projectId || '', detail: String(detail || '').slice(0, 300)
  });
}

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) throw err_('Server sedang sibuk, coba lagi sebentar.');
  try {
    const result = fn();
    SpreadsheetApp.flush();
    bumpRev_();
    return result;
  } finally { lock.releaseLock(); }
}

/* ---- Nomor versi data: naik setiap ada perubahan, dipakai semua perangkat untuk sinkron ---- */
function getRev_() {
  return Number(PropertiesService.getScriptProperties().getProperty('rev') || 0);
}

function bumpRev_() {
  const props = PropertiesService.getScriptProperties();
  props.setProperty('rev', String(Number(props.getProperty('rev') || 0) + 1));
}

/** Trigger installable: edit manual langsung di Google Sheets juga ikut tersinkron ke aplikasi. */
function onSheetEdit() {
  const lock = LockService.getScriptLock();
  if (lock.tryLock(5000)) { try { bumpRev_(); } finally { lock.releaseLock(); } }
}

/* ============================ HELPERS =========================== */

function pick_(src, keys) {
  const o = {};
  keys.forEach(function (k) {
    if (src[k] === undefined) return;
    const v = src[k];
    o[k] = Array.isArray(v) ? v.join(',') : (v === null ? '' : String(v).trim());
  });
  return o;
}

function splitIds_(s) { return String(s || '').split(',').map(function (x) { return x.trim(); }).filter(String); }

function indexBy_(arr, key) { const o = {}; arr.forEach(function (r) { o[r[key]] = r; }); return o; }

function uid_(prefix) { return prefix + '-' + Utilities.getUuid().replace(/-/g, '').slice(0, 10); }

function now_() { return Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd HH:mm'); }

function shiftDate_(ymd, days) {
  const p = String(ymd).slice(0, 10).split('-').map(Number);
  const d = new Date(Date.UTC(p[0], p[1] - 1, p[2] + days));
  return d.toISOString().slice(0, 10);
}

function today_() { return Utilities.formatDate(new Date(), CONFIG.TIMEZONE, 'yyyy-MM-dd'); }

function daysBetween_(a, b) {
  const pa = String(a).slice(0, 10).split('-').map(Number), pb = String(b).slice(0, 10).split('-').map(Number);
  return Math.round((Date.UTC(pb[0], pb[1] - 1, pb[2]) - Date.UTC(pa[0], pa[1] - 1, pa[2])) / 86400000);
}

function fmtDate_(s) {
  if (!s) return '—';
  const bln = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const p = String(s).slice(0, 10).split('-').map(Number);
  return p[2] + ' ' + bln[p[1] - 1] + ' ' + p[0];
}

function fmtMoney_(v, cur) {
  const n = Number(v);
  if (!v || isNaN(n)) return '—';
  return (cur || 'IDR') + ' ' + n.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function esc_(s) {
  return String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function err_(msg, code) { const e = new Error(msg); e.code = code || 'ERR'; return e; }
