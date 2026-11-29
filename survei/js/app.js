/* app.js — router, beranda (menu kotak), login, pengisian survei, antrean offline, halaman publik */
/* Menu di dalam proyek — perm mengacu ke Core.PROJ_PERM; paket = fitur yang harus ada di paket proyek */
const TILES = [
  { id: 'isi', label: 'Isi Survei', ico: 'clip', c: 'c1', href: '#/isi', perm: 'isi' },
  { id: 'antrean', label: 'Kirim Tertunda', ico: 'sync', c: 'c8', href: '#/antrean', perm: 'isi', badge: true },
  { id: 'kiosk', label: 'Mode Kiosk', ico: 'tablet', c: 'c5', href: '#/kiosk-setup', perm: 'isi' },
  { id: 'tugas', label: 'Tugas Tim', ico: 'kanban', c: 'c3', href: '#/tugas', perm: 'lihat' },
  { id: 'dash', label: 'Hasil Survei', ico: 'pie', c: 'c2', href: '#/dashboard', perm: 'agregat' },
  { id: 'lap', label: 'Laporan', ico: 'doc', c: 'c3', href: '#/laporan', perm: 'agregat' },
  { id: 'data', label: 'Data Jawaban', ico: 'table', c: 'c6', href: '#/data', perm: 'data' },
  { id: 'impor', label: 'Impor Data', ico: 'upl', c: 'c7', href: '#/impor', perm: 'edit_data', paket: 'impor' },
  { id: 'forms', label: 'Kuesioner', ico: 'build', c: 'c4', href: '#/forms', perm: 'kelola' },
  { id: 'std', label: 'Template SKM', ico: 'star', c: 'c7', href: '#/forms/new?tpl=standar', perm: 'kelola' },
  { id: 'anggota', label: 'Anggota', ico: 'team', c: 'c5', href: '#/anggota', perm: 'lihat' },
  { id: 'share', label: 'Sebar QR & Link', ico: 'qr', c: 'c9', href: '#/bagikan', perm: 'kelola' },
  { id: 'embed', label: 'Pasang di Website', ico: 'code', c: 'c2', href: '#/embed', perm: 'kelola', paket: 'dashboard_publik' },
  { id: 'periode', label: 'Periode', ico: 'cal', c: 'c10', href: '#/periode', perm: 'kelola' },
  { id: 'faskes', label: 'Tempat & Unit', ico: 'hosp', c: 'c6', href: '#/faskes', perm: 'kelola' },
  { id: 'help', label: 'Bantuan', ico: 'help', c: 'c8', href: '#/bantuan', perm: 'lihat' }
];
const SA_ROUTES = { pengguna: 1, pesanan: 1, pengaturan: 1 };

const App = {
  base: location.origin + location.pathname.replace(/index\.html$/, ''),
  pubSettings: null,

  async start() {
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => { });
    if (DEMO) { const b = document.createElement('div'); b.className = 'demo-bar'; b.textContent = 'MODE DEMO — data contoh tersimpan di browser ini. Isi API_URL di js/config.js untuk memakai Google Sheets.'; document.body.prepend(b); }
    UI.netbar();
    window.addEventListener('hashchange', () => this.route());
    try { this.pubSettings = await API.call('publicSettings'); Theme.apply(this.pubSettings); await Store.put('cache', this.pubSettings, 'pubSettings'); }
    catch (e) { const c = await Store.get('cache', 'pubSettings').catch(() => null); this.pubSettings = c && typeof c === 'object' ? c : {}; }
    this.route();
    Sync.badge(); Sync.push();
  },

  back() { if (history.length > 1) history.back(); else location.hash = '#/'; },

  parse() {
    const h = location.hash.replace(/^#\/?/, '');
    const [path, qs] = h.split('?');
    const parts = path.split('/').filter(Boolean);
    const q = Object.fromEntries(new URLSearchParams(qs || ''));
    return { parts, q };
  },

  async route() {
    Dash.destroy(); Tour.stop(false);
    $$('.overlay').forEach(o => o.remove()); // tutup sheet/modal saat pindah halaman
    document.body.classList.remove('kiosk', 'respond');
    const { parts, q } = this.parse();
    const r = parts[0] || '';
    const pub = { f: 1, kiosk: 1, pd: 1, login: 1, daftar: 1, paket: 1, undangan: 1 };
    if (!Session.user && !pub[r]) { await WS.landing(); Tour.pasang(); return; }
    if (Session.user && Session.user.harus_ganti && r !== 'ganti-password') { location.hash = '#/ganti-password'; return; }
    const map = {
      '': Views.home, login: Views.login, daftar: Views.daftar, 'ganti-password': Views.gantiPassword, isi: Views.isi, f: Views.respond, kiosk: Views.kiosk, 'kiosk-setup': Views.kioskSetup,
      antrean: Views.antrean, profil: Views.profil, pd: Views.publicDash, bantuan: Views.bantuan,
      paket: WS.paket, undangan: WS.undangan, p: WS.proyek, tugas: WS.tugas, anggota: WS.anggota, pesanan: Admin.pesanan,
      forms: Admin.forms, data: Admin.data, dashboard: Admin.dashboard, laporan: Admin.laporan, periode: Admin.periode,
      faskes: Admin.faskes, pengguna: Admin.pengguna, bagikan: Admin.bagikan, embed: Admin.embed, pengaturan: Admin.pengaturan, impor: Importer.view
    };
    if (SA_ROUTES[r] && !Session.is('superadmin')) { UI.toast('Menu khusus Super Admin', 'bad'); location.hash = '#/'; return; }
    const tile = TILES.find(t => t.href.replace('#/', '').split(/[/?]/)[0] === r);
    const fn = map[r];
    if (!fn) { location.hash = '#/'; return; }
    window.scrollTo(0, 0);
    try {
      if (tile && r !== 'antrean' && r !== 'bantuan') {
        await Master.load();
        const pk = Master.data.paket || {};
        if (!Session.bisa(tile.perm) || (tile.paket && !pk[tile.paket])) { UI.toast(tile.paket && !pk[tile.paket] ? 'Fitur ini tidak tersedia pada paket ' + pk.nama : 'Menu ini tidak tersedia untuk peran Anda di proyek ini', 'bad'); location.hash = '#/p/' + Session.proj; return; }
      }
      await fn.call(Views, parts, q);
      Tour.pasang();
    }
    catch (e) {
      if (e.noProject) { UI.toast(e.message); location.hash = '#/'; return; }
      console.error(e); this.view(UI.topbar('Terjadi kesalahan') + `<div class="wrap mt"><div class="card">${UI.empty(e.message, 'x')}<button class="btn block" onclick="App.route()">Coba lagi</button></div></div>`); }
  },

  view(html, nav = true) {
    $('#app').innerHTML = html + (nav && Session.user ? this.bnav() : '');
    Sync.badge();
  },

  bnav() {
    const r = this.parse().parts[0] || '';
    const it = (href, ico, lbl, key) => `<a href="${href}" class="${r === key ? 'on' : ''}">${I(ico)}<span>${lbl}</span></a>`;
    const pj = Session.proj;
    const isi = pj && Master.loaded && Session.bisa('isi');
    return `<nav class="bnav">${it('#/', 'home', 'Beranda', '')}${pj ? it('#/p/' + pj, 'folder', 'Proyek ini', 'p') : it('#/bantuan', 'help', 'Bantuan', 'bantuan')}
      ${isi ? `<a href="#/isi" class="fab"><span class="fab-in">${I('plus')}</span><span>Isi Survei</span></a>` : pj && Master.loaded && Session.bisa('lihat') ? `<a href="#/tugas" class="fab"><span class="fab-in">${I('kanban')}</span><span>Tugas</span></a>` : ''}
      <a href="#/antrean" class="${r === 'antrean' ? 'on' : ''}">${I('sync')}<span>Sinkron</span><span class="badge hidden" data-qbadge></span></a>
      ${it('#/profil', 'user', 'Profil', 'profil')}</nav>`;
  }
};

const Views = {
  /* ---------- Login (email + password) ---------- */
  async login(parts, q) {
    q = q || {};
    if (Session.user) { location.hash = q.inv ? '#/undangan/' + q.inv : '#/'; return; }
    const s = App.pubSettings || {};
    App.view(`<div class="landing-hero" style="padding-bottom:70px"><div class="wrap">${UI.logo(s)}<h1>Masuk Petugas</h1><p>${esc(s.app_nama || '')}</p></div></div>
      <div class="wrap narrow"><form class="card" style="margin-top:-46px" id="l-form" autocomplete="on">
        <div class="field"><label>Email</label><input class="inp" type="email" id="l-email" autocomplete="username" required placeholder="nama@instansi.go.id"></div>
        <div class="field"><label>Password</label><div class="row" style="gap:6px"><input class="inp grow" type="password" id="l-pw" autocomplete="current-password" required><button type="button" class="ibtn" id="l-eye" style="border:1.5px solid var(--line)">${I('eye')}</button></div></div>
        <div class="err hidden" id="l-err"></div>
        <button class="btn lg block" type="submit" id="l-go">${I('lock')} Masuk</button>
        <p class="center small muted mt">Belum punya akun? <a href="#/daftar${q.inv ? '?inv=' + encodeURIComponent(q.inv) : ''}"><b>Daftar</b></a> · <a href="${esc(waAdmin('Saya butuh bantuan masuk ke aplikasi (lupa password / akun belum aktif).'))}" target="_blank" rel="noopener" id="l-wa"><b>Lupa password? Hubungi admin</b></a></p>
        ${DEMO ? `<div class="mt" style="border-top:1px dashed var(--line);padding-top:12px"><p class="small muted" style="margin:0 0 8px">Mode demo — semua akun memakai password <code>demo1234</code>. Ketuk untuk mengisi:</p><div class="row wrap" id="demo-users"></div></div>` : ''}
        <button type="button" class="btn line block mt" onclick="location.hash='#/'">${I('back')} Kembali</button></form>${UI.mitra(s, 'flat mt')}</div>`, false);
    $('#l-eye').onclick = () => { const p = $('#l-pw'); p.type = p.type === 'password' ? 'text' : 'password'; };
    $('#l-form').onsubmit = async ev => {
      ev.preventDefault();
      const err = $('#l-err'), btn = $('#l-go');
      err.classList.add('hidden'); btn.disabled = true; btn.textContent = 'Memeriksa…';
      try {
        const r = await API.call('login', { email: $('#l-email').value.trim(), password: $('#l-pw').value, invite: q.inv || undefined });
        Session.set(r.token, r.user); Session.setProj('');
        if (r.joined) Session.setProj(r.joined.project_id);
        if (r.inviteError) UI.toast('Undangan: ' + r.inviteError, 'bad');
        if (r.user.harus_ganti) { UI.toast('Silakan ganti password Anda terlebih dahulu'); location.hash = '#/ganti-password'; return; }
        UI.toast('Selamat datang, ' + (r.user.nama || r.user.email), 'ok'); location.hash = r.joined ? '#/p/' + r.joined.project_id : '#/';
      } catch (e) {
        const em = $('#l-email').value.trim();
        err.innerHTML = esc(e.message) + (/menunggu|ditolak|dinonaktifkan|Hubungi|salah|Terlalu banyak/.test(e.message) ? `<a class="btn wa sm block mt" target="_blank" rel="noopener" href="${esc(waAdmin('Saya tidak bisa masuk dengan email ' + em + '. Pesan aplikasi: "' + e.message + '"'))}">${I('wa')} Hubungi admin via WhatsApp</a>` : '');
        err.classList.remove('hidden'); btn.disabled = false; btn.innerHTML = I('lock') + ' Masuk';
      }
    };
    if (DEMO) {
      const users = await API.call('demoUsers');
      const lbl = { 'superadmin@demo.id': 'Super Admin', 'koordinator@demo.id': 'Koordinator', 'datamanager@demo.id': 'Data Manager', 'enumerator@demo.id': 'Enumerator', 'kadinkes@demo.id': 'Pengamat' };
      $('#demo-users').innerHTML = users.map(u => `<button type="button" class="chip" style="border:0;cursor:pointer" data-e="${esc(u.email)}">${esc(lbl[u.email] || u.nama)}</button>`).join('');
      $$('[data-e]').forEach(x => x.onclick = () => { $('#l-email').value = x.dataset.e; $('#l-pw').value = 'demo1234'; });
    }
  },

  /* ---------- Pendaftaran akun ---------- */
  async daftar(parts, q) {
    q = q || {};
    if (Session.user) { location.hash = '#/'; return; }
    const s = App.pubSettings || {};
    let inv = null;
    if (q.inv) { try { inv = await API.call('inviteInfo', { token: q.inv }); } catch (e) { UI.toast(e.message, 'bad'); } }
    const pkSel = Core.PAKET[q.paket] ? q.paket : 'uji_coba';
    App.view(`<div class="landing-hero" style="padding-bottom:70px"><div class="wrap">${UI.logo(s)}<h1>${inv ? 'Daftar & Bergabung' : 'Daftar Akun'}</h1><p>${inv ? 'Proyek: ' + esc(inv.project.nama) : 'Project Koordinator aktif setelah disetujui admin'}</p></div></div>
      <div class="wrap narrow"><form class="card" style="margin-top:-46px" id="d-form" autocomplete="on">
        ${inv ? `<div class="card small" style="background:var(--pri-soft);box-shadow:none;margin-bottom:12px">Anda diundang sebagai <b>${esc(Core.PROJ_ROLES[inv.peran])}</b>. Akun langsung aktif setelah mendaftar.</div>` : `
        <div class="field"><label>Jenis akun</label><div class="acc-type" id="d-type">
          <button type="button" data-r="koordinator" class="on">${I('brief')}<b>Project Koordinator</b><span>Membuat & mengelola proyek survei sendiri</span></button>
          <button type="button" data-r="pengguna">${I('user')}<b>Anggota Tim</b><span>Bergabung ke proyek orang lain (perlu undangan)</span></button></div></div>
        <div class="field" id="d-pkf"><label>Paket</label><select class="inp" id="d-pk">${PAKET_URUT.map(k => `<option value="${k}" ${k === pkSel ? 'selected' : ''}>${esc(Core.PAKET[k].nama)} — ${hargaPaket(Core.PAKET[k])}</option>`).join('')}</select><div class="help">Selain Uji Coba, admin akan menghubungi Anda untuk aktivasi & pembayaran. <a href="#/paket/${pkSel}">Lihat detail paket</a></div></div>`}
        <div class="field"><label>Nama lengkap *</label><input class="inp" id="d-nama" autocomplete="name" required></div>
        <div class="field"><label>Email *</label><input class="inp" type="email" id="d-email" autocomplete="email" required value="${esc(q.email || '')}" ${q.email ? 'readonly' : ''}></div>
        <div class="field" id="d-inf"><label>Instansi / fasilitas</label><input class="inp" id="d-ins" placeholder="mis. Puskesmas Kota Maju"></div>
        <div class="field"><label>Nomor HP / WhatsApp</label><input class="inp" type="tel" id="d-tel" autocomplete="tel"></div>
        <div class="field"><label>Password *</label><input class="inp" type="password" id="d-pw" autocomplete="new-password" required minlength="8"><div class="help">Minimal 8 karakter, kombinasi huruf dan angka.</div></div>
        <div class="field"><label>Ulangi password *</label><input class="inp" type="password" id="d-pw2" autocomplete="new-password" required></div>
        ${inv ? '' : `<div class="field"><label>Keterangan</label><textarea class="inp" id="d-cat" rows="2" placeholder="mis. rencana survei, jumlah unit layanan"></textarea></div>`}
        <input type="text" id="d-web" name="website" tabindex="-1" autocomplete="off" aria-hidden="true" class="hp">
        <div class="err hidden" id="d-err"></div>
        <button class="btn lg block" type="submit" id="d-go">${I('user')} ${inv ? 'Daftar & bergabung' : 'Kirim pendaftaran'}</button>
        <p class="center small muted mt">Sudah punya akun? <a href="#/login${q.inv ? '?inv=' + encodeURIComponent(q.inv) : ''}"><b>Masuk</b></a></p></form></div>`, false);
    let role = 'koordinator';
    $$('#d-type button').forEach(b => b.onclick = () => { role = b.dataset.r; $$('#d-type button').forEach(x => x.classList.toggle('on', x === b)); $('#d-pkf').classList.toggle('hidden', role !== 'koordinator'); if (role === 'pengguna') UI.toast('Tip: minta Koordinator mengirim tautan undangan agar akun langsung aktif'); });
    $('#d-form').onsubmit = async ev => {
      ev.preventDefault();
      const err = $('#d-err'), btn = $('#d-go');
      const show = m => { err.textContent = m; err.classList.remove('hidden'); };
      err.classList.add('hidden');
      const pw = $('#d-pw').value;
      if (pw !== $('#d-pw2').value) return show('Ulangi password tidak sama');
      if (pw.length < 8 || !/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return show('Password minimal 8 karakter dan mengandung huruf serta angka');
      btn.disabled = true; btn.textContent = 'Mengirim…';
      const email = $('#d-email').value.trim();
      try {
        const r = await API.call('register', { nama: $('#d-nama').value, email, telepon: $('#d-tel').value, instansi: $('#d-ins').value, password: pw, role: inv ? 'pengguna' : role, paket: $('#d-pk') ? $('#d-pk').value : '', catatan: $('#d-cat') ? $('#d-cat').value : '', invite: q.inv || undefined, website: $('#d-web').value });
        if (r.status === 'disetujui') {
          const l = await API.call('login', { email, password: pw });
          Session.set(l.token, l.user); Session.setProj(r.project_id);
          UI.toast('Selamat datang! Anda telah bergabung ke proyek', 'ok'); location.hash = '#/p/' + r.project_id; return;
        }
        $('#d-form').innerHTML = `<div class="thanks" style="padding:24px 8px"><div class="big">${I('check')}</div><h2>Pendaftaran terkirim</h2><p class="muted">Akun <b>${esc(email)}</b> menunggu persetujuan admin. ${role === 'koordinator' ? 'Untuk paket berbayar, tim kami akan menghubungi Anda.' : 'Agar langsung aktif, minta Koordinator proyek mengirim tautan undangan.'}</p><a class="btn lg mt" href="#/login">Ke halaman masuk</a><a class="btn wa mt" target="_blank" rel="noopener" href="${esc(KONTAK('Saya baru mendaftar akun ' + (role === 'koordinator' ? 'Project Koordinator' : 'Anggota Tim') + ' dengan email ' + email + '. Mohon dibantu persetujuannya.'))}">${I('wa')} Hubungi admin via WhatsApp</a></div>`;
      } catch (e) { show(e.message); btn.disabled = false; btn.innerHTML = I('user') + ' Kirim pendaftaran'; }
    };
  },

  /* ---------- Ganti password ---------- */
  async gantiPassword() {
    const wajib = Session.user && Session.user.harus_ganti;
    App.view(UI.topbar('Ganti Password', { noBack: wajib }) + `<div class="wrap narrow mt"><form class="card" id="g-form">
      ${wajib ? '<div class="card small" style="background:#fef3c7;box-shadow:none;margin-bottom:14px">Demi keamanan, ganti password sementara Anda sebelum memakai aplikasi.</div>' : ''}
      <div class="field"><label>Password saat ini</label><input class="inp" type="password" id="g-old" autocomplete="current-password" required></div>
      <div class="field"><label>Password baru</label><input class="inp" type="password" id="g-new" autocomplete="new-password" required><div class="help">Minimal 8 karakter, kombinasi huruf dan angka.</div></div>
      <div class="field"><label>Ulangi password baru</label><input class="inp" type="password" id="g-new2" autocomplete="new-password" required></div>
      <div class="err hidden" id="g-err"></div><button class="btn lg block" type="submit">Simpan password</button>
      ${wajib ? `<button type="button" class="btn line block mt" id="g-out">Keluar</button>` : ''}</form></div>`, !wajib);
    const o = $('#g-out'); if (o) o.onclick = () => { Session.clear(); location.hash = '#/login'; };
    $('#g-form').onsubmit = async ev => {
      ev.preventDefault();
      const err = $('#g-err'); const show = m => { err.textContent = m; err.classList.remove('hidden'); };
      if ($('#g-new').value !== $('#g-new2').value) return show('Ulangi password tidak sama');
      try {
        const r = await API.call('gantiPassword', { lama: $('#g-old').value, baru: $('#g-new').value });
        const u = Session.user; u.harus_ganti = false; Session.set(r.token || Session.token, u);
        UI.toast('Password berhasil diganti', 'ok'); location.hash = '#/';
      } catch (e) { show(e.message); }
    };
  },

  /* ---------- Beranda setelah login = workspace proyek ---------- */
  home() { return WS.home(); },

  /* ---------- Isi survei (enumerator) ---------- */
  async isi(parts, q) {
    const M = await Master.load();
    if (parts[1]) {
      const form = M.forms.find(f => f.id === parts[1]);
      if (!form) throw new Error('Form tidak tersedia di perangkat ini. Sinkronkan data master.');
      App.view('<div id="r"></div>', false);
      Renderer.mount($('#r'), {
        form, faskes: Master.faskesForForm(form), units: M.units.filter(u => !form.unit_ids || !form.unit_ids.length || form.unit_ids.includes(u.id)),
        faskes_id: q.fk, unit_id: q.u, mode: 'enumerator', settings: M.settings,
        onSubmit: async item => { await Sync.enqueue(item); },
        onDone: () => { location.hash = '#/'; }, onClose: () => App.back()
      });
      return;
    }
    const forms = M.forms.filter(f => f.status === 'aktif' && (f.mode_input || []).includes('enumerator'));
    App.view(UI.topbar('Isi Survei', { right: `<button class="ibtn" id="i-ref" title="Perbarui">${I('sync')}</button>` }) + `<div class="wrap narrow mt">
      <div class="card" style="background:var(--pri-soft);box-shadow:none"><div class="row">${I('wifi0')}<div class="small">Form yang tampil sudah tersimpan di perangkat. Anda tetap bisa mengisi survei tanpa internet; data dikirim otomatis saat online.</div></div></div>
      <div class="list mt">${forms.length ? forms.map(f => `<a class="li" href="#/isi/${f.id}"><div class="li-ico c1">${I('clip')}</div><div class="grow"><div class="li-t">${esc(f.judul)}</div><div class="li-s">${f.pertanyaan.filter(x => !Core.NON_INPUT[x.tipe]).length} pertanyaan · ${esc((Master.period(f.periode_id) || {}).nama || 'tanpa periode')}</div></div>${I('chev', 'chev')}</a>`).join('') : UI.empty('Belum ada survei aktif untuk Anda.')}</div></div>`);
    $('#i-ref').onclick = async () => { await Master.load(true); UI.toast('Data master diperbarui', 'ok'); App.route(); };
  },

  /* ---------- Responden mandiri (link / QR / WA) ---------- */
  async respond(parts, q, kiosk) {
    document.body.classList.add(kiosk ? 'kiosk' : 'respond');
    App.view(UI.loader('Menyiapkan survei…'), false);
    const id = parts[1];
    let pf;
    try { pf = await API.call('publicForm', { form_id: id }); await Store.put('cache', pf, 'pf_' + id); }
    catch (e) { pf = await Store.get('cache', 'pf_' + id); if (!pf) throw e; }
    Theme.apply(pf.settings);
    App.view('<div id="r"></div>' + (kiosk ? `<button class="ibtn" id="k-fs" title="Layar penuh" style="position:fixed;right:10px;bottom:10px;background:#fff;box-shadow:var(--shadow);z-index:50">${I('expand')}</button>` : ''), false);
    const fs = $('#k-fs'); if (fs) fs.onclick = () => { if (!document.fullscreenElement) document.documentElement.requestFullscreen().catch(() => { }); else document.exitFullscreen(); };
    Renderer.mount($('#r'), {
      form: pf.form, faskes: pf.faskes, units: pf.units, faskes_id: q.fk, unit_id: q.u, mode: kiosk ? 'kiosk' : 'responden', settings: pf.settings, kiosk,
      onSubmit: async item => {
        item.client_uuid = crypto.randomUUID ? crypto.randomUUID() : Core.uid('c_');
        item.ts = new Date().toISOString();
        try {
          const r = await API.call('submit', { items: [item] });
          if (r.err && r.err[item.client_uuid]) throw new Error(r.err[item.client_uuid]);
        } catch (e) {
          if (/Validasi|tidak menerima|Fasilitas|wajib/.test(e.message)) throw e;
          await Store.put('queue', Object.assign(item, { status_kirim: 'menunggu' })); // offline: simpan, kirim nanti
        }
      }
    });
  },
  kiosk(parts, q) { return Views.respond(parts, q, true); },

  async kioskSetup() {
    const M = await Master.load();
    const forms = M.forms.filter(f => f.status === 'aktif' && (f.mode_input || []).includes('kiosk'));
    App.view(UI.topbar('Mode Kiosk') + `<div class="wrap narrow mt"><div class="card">
      <p class="muted" style="margin-top:0">Pasang tablet di ruang tunggu. Setelah responden selesai, layar kembali ke awal otomatis. Kunci fasilitas/unit agar responden tidak perlu memilih.</p>
      ${forms.length ? `<div class="field"><label>Survei</label><select class="inp" id="k-f">${UI.opts(forms, '', 'id', 'judul')}</select></div>
      <div class="field"><label>Kunci fasilitas</label><select class="inp" id="k-fk">${UI.opts(Master.myFaskes(), '', 'id', 'nama', '— Responden memilih sendiri —')}</select></div>
      <div class="field"><label>Kunci unit layanan</label><select class="inp" id="k-u" disabled><option value="">— Responden memilih sendiri —</option></select></div>
      <button class="btn lg block" id="k-go">${I('tablet')} Buka mode kiosk</button>
      <p class="help">Tip: gunakan fitur "Tambahkan ke layar utama" dan aktifkan pin layar (Android) agar tablet tetap di aplikasi.</p>` : UI.empty('Belum ada survei aktif yang mengizinkan mode kiosk. Aktifkan di Form Builder > Pengaturan.')}</div></div>`);
    if (!forms.length) return;
    $('#k-fk').onchange = () => { const u = Master.unitsOf($('#k-fk').value); $('#k-u').innerHTML = UI.opts(u, '', 'id', 'nama', '— Responden memilih sendiri —'); $('#k-u').disabled = !u.length; };
    $('#k-go').onclick = () => { const p = new URLSearchParams(); if ($('#k-fk').value) p.set('fk', $('#k-fk').value); if ($('#k-u').value) p.set('u', $('#k-u').value); location.hash = '#/kiosk/' + $('#k-f').value + (p.toString() ? '?' + p : ''); };
  },

  /* ---------- Antrean offline ---------- */
  async antrean() {
    const items = await Sync.pending();
    const M = Master.loaded ? Master.data : await Master.load().catch(() => Master.data);
    App.view(UI.topbar('Kirim Tertunda') + `<div class="wrap narrow mt">
      <div class="card"><div class="row"><div class="grow"><div class="k-lbl small muted">Belum terkirim</div><div style="font-size:28px;font-weight:800">${items.length}</div></div>
        <button class="btn" id="a-push" ${items.length ? '' : 'disabled'}>${I('sync')} Kirim sekarang</button></div>
        <div class="help">Status: ${DEMO ? 'mode demo' : navigator.onLine ? '🟢 online' : '🔴 offline'} · Data tersimpan aman di perangkat sampai berhasil dikirim.</div></div>
      <div class="list mt">${items.length ? items.sort((a, b) => a.ts < b.ts ? 1 : -1).map(it => `<div class="li"><div class="li-ico ${it.status_kirim === 'gagal' ? 'c10' : 'c3'}">${I(it.status_kirim === 'gagal' ? 'x' : 'clip')}</div>
        <div class="grow"><div class="li-t">${esc((Master.form(it.form_id) || {}).judul || it.form_id)}</div><div class="li-s">${esc(Master.faskesName(it.faskes_id))}${it.unit_id ? ' · ' + esc(Master.unitName(it.unit_id)) : ''} · ${fmt.dt(it.ts)}</div>
        ${it.error ? `<div class="err">${esc(it.error)}</div>` : ''}</div><button class="ibtn" data-del="${it.client_uuid}">${I('trash')}</button></div>`).join('') : UI.empty('Semua data sudah terkirim 🎉', 'check')}</div>
      ${items.length ? `<button class="btn line block mt" id="a-bak">${I('dl')} Unduh cadangan (JSON)</button>` : ''}</div>`);
    const p = $('#a-push'); if (p) p.onclick = async () => { p.disabled = true; await Sync.push(true); Views.antrean(); };
    const b = $('#a-bak'); if (b) b.onclick = () => UI.download('antrean-skm-' + fmt.today() + '.json', new Blob([JSON.stringify(items, null, 2)], { type: 'application/json' }));
    $$('[data-del]').forEach(x => x.onclick = async () => { if (await UI.confirm('Hapus data ini dari antrean? Data yang dihapus tidak bisa dikembalikan.', 'Hapus', true)) { await Store.del('queue', x.dataset.del); Views.antrean(); } });
  },

  /* ---------- Profil ---------- */
  async profil() {
    const u = Session.user;
    App.view(UI.topbar('Profil', { noBack: true }) + `<div class="wrap narrow mt">
      <div class="card center"><div class="avatar" style="width:72px;height:72px;margin:0 auto;background:var(--pri-soft);color:var(--pri);font-size:28px">${u.foto ? `<img src="${esc(u.foto)}">` : esc((u.nama || u.email)[0].toUpperCase())}</div>
        <h3 style="margin-top:10px">${esc(u.nama || '')}</h3><div class="muted">${esc(u.email)}</div><div class="mt"><span class="chip">${esc(Core.ROLES[u.role])}</span>${u.role === 'koordinator' ? ` <span class="chip gray">${esc((u.kuota || {}).nama || '')}</span>` : ''}</div></div>
      <div class="list mt">
        ${Session.proj ? `<div class="li" id="p-sync"><div class="li-ico c8">${I('sync')}</div><div class="grow"><div class="li-t">Perbarui data proyek</div><div class="li-s">Form, fasilitas & unit untuk mode offline</div></div></div>` : ''}
        <a class="li" href="#/paket"><div class="li-ico c7">${I('gift')}</div><div class="grow"><div class="li-t">Paket layanan</div><div class="li-s">Lihat & bandingkan paket</div></div></a>
        <a class="li" href="#/antrean"><div class="li-ico c3">${I('clip')}</div><div class="grow li-t">Antrean offline</div><span class="badge hidden" data-qbadge></span></a>
        <a class="li" target="_blank" rel="noopener" href="${esc(waAdmin('Saya butuh bantuan terkait akun/proyek saya di Survey Master.'))}"><div class="li-ico c5">${I('wa')}</div><div class="grow"><div class="li-t">Hubungi admin</div><div class="li-s">WhatsApp ${esc((App.pubSettings || {}).kontak_wa || ADMIN_WA)}</div></div></a>
        <div class="li" id="p-tour"><div class="li-ico c3">${I('help')}</div><div class="grow"><div class="li-t">Putar ulang semua tips</div><div class="li-s">Tur akan muncul lagi di setiap halaman</div></div></div>
        <label class="li switch" style="margin:0"><span class="li-ico c9">${I('eye')}</span><span class="grow li-t">Tampilkan tips otomatis</span><input type="checkbox" id="p-tauto" ${localStorage.getItem('skm_tour_mati') ? '' : 'checked'}></label>
        <a class="li" href="#/ganti-password"><div class="li-ico c5">${I('lock')}</div><div class="grow li-t">Ganti password</div></a>
        <a class="li" href="#/bantuan"><div class="li-ico c2">${I('help')}</div><div class="grow li-t">Bantuan</div></a>
        <div class="li" id="p-out"><div class="li-ico c10">${I('out')}</div><div class="grow li-t" style="color:var(--bad)">Keluar</div></div>
      </div><p class="center small muted mt">Versi ${esc(window.CONFIG.APP_VERSION)}${DEMO ? ' · demo' : ''}</p></div>`);
    $('#p-tour').onclick = () => { Tour.reset(); localStorage.removeItem('skm_tour_mati'); UI.toast('Tips akan muncul lagi di setiap halaman', 'ok'); location.hash = '#/'; };
    $('#p-tauto').onchange = e => { if (e.target.checked) localStorage.removeItem('skm_tour_mati'); else localStorage.setItem('skm_tour_mati', '1'); };
    const ps = $('#p-sync'); if (ps) ps.onclick = async () => { await Master.load(true); UI.toast('Data proyek diperbarui', 'ok'); };
    $('#p-out').onclick = async () => {
      const n = await Store.count('queue');
      if (n && !(await UI.confirm(n + ' data belum terkirim. Data tetap tersimpan di perangkat ini. Tetap keluar?', 'Keluar'))) return;
      Session.clear(); Session.setProj(''); location.hash = '#/';
    };
  },

  /* ---------- Dashboard publik ---------- */
  async publicDash(parts, q) {
    App.view(UI.loader(), false);
    const id = parts[1];
    const st = { faskes_id: q.fk || '', dari: q.dari || '', sampai: q.sampai || '' };
    const d = await API.call('publicDashboard', { form_id: id, filter: st });
    Theme.apply(d.settings);
    const draw = async () => {
      const data = await API.call('publicDashboard', { form_id: id, filter: st });
      await Dash.render($('#pd-body'), { form: data.form, agg: data.agg, faskes: data.faskes, units: data.units, publik: true });
    };
    App.view(`<div class="hero" style="padding-bottom:28px"><div class="wrap"><div class="hero-top">${UI.logo(d.settings)}<div class="grow"><div class="hello">${esc(d.settings.instansi || '')}</div><div class="name">Hasil ${esc(d.form.judul)}</div></div>
      ${Session.user ? `<button class="ibtn" style="color:#fff" onclick="App.back()">${I('x')}</button>` : `<a class="ibtn" style="color:#fff" href="#/">${I('home')}</a>`}</div></div></div>
      <div class="wrap mt"><div class="filters"><select class="inp" id="pd-fk">${UI.opts(d.faskes.filter(f => d.agg.faskes[f.id]), st.faskes_id, 'id', 'nama', 'Semua fasilitas')}</select>
      <input type="date" class="inp" id="pd-dari" value="${st.dari}"><input type="date" class="inp" id="pd-sampai" value="${st.sampai}"></div>
      <div id="pd-body" class="mt"></div><p class="center small muted mt2">Diperbarui ${fmt.dt(new Date())} · ${esc(d.settings.app_nama || '')}</p></div>`, false);
    ['pd-fk', 'pd-dari', 'pd-sampai'].forEach(k => $('#' + k).onchange = () => { st.faskes_id = $('#pd-fk').value; st.dari = $('#pd-dari').value; st.sampai = $('#pd-sampai').value; draw(); });
    await Dash.render($('#pd-body'), { form: d.form, agg: d.agg, faskes: d.faskes, units: d.units, publik: true });
  },

  bantuan() {
    const step = (n, t, d) => `<div class="li" style="cursor:default;align-items:flex-start"><div class="li-ico c1" style="font-weight:800">${n}</div><div class="grow"><div class="li-t">${t}</div><div class="li-s">${d}</div></div></div>`;
    App.view(UI.topbar('Bantuan') + `<div class="wrap narrow mt">
      <div class="card" style="background:var(--pri-soft);box-shadow:none"><div class="row"><div class="grow small"><b>Bingung?</b> Ketuk tombol <b>?</b> di kiri bawah pada halaman mana pun untuk melihat tips halaman tersebut.</div><button class="btn sm" id="bt-tour">${I('help')} Putar tur</button></div></div>
      <a class="card kontak-card" style="text-decoration:none;color:inherit" target="_blank" rel="noopener" href="${esc(waAdmin('Saya butuh bantuan menggunakan aplikasi Survey Master.'))}"><span class="t-ico c5" style="width:44px;height:44px">${I('wa')}</span><div class="grow"><b>Masih bingung? Hubungi admin</b><div class="small muted">WhatsApp ${esc((App.pubSettings || {}).kontak_wa || ADMIN_WA)}</div></div>${I('chev', 'chev')}</a>
      <div class="sec-title"><h3>Alur kerja</h3></div><div class="list">
        ${step(1, 'Buat proyek', 'Project Koordinator menekan "Proyek baru" di Workspace. Kuota proyek, jumlah fasilitas, respons dan fitur mengikuti paket akun.')}
        ${step(2, 'Atur tim & visibilitas', 'Menu Anggota: tambah akun via email atau kirim tautan undangan (WhatsApp). Peran: Koordinator, Data Manager, Enumerator, Pengamat. Atur pengisian publik & dashboard publik di Pengaturan proyek.')}
        ${step(3, 'Siapkan data master', 'Faskes & Unit, Periode Survei, serta kop & penandatangan laporan (Pengaturan proyek).')}
        ${step(4, 'Buat instrumen', 'Form Builder > Instrumen Standar (9 unsur PermenPAN-RB 14/2017) atau Instrumen Baru. Buka "Logika & alur" pada tiap pertanyaan untuk skip logic.')}
        ${step(5, 'Kumpulkan data', 'Enumerator: Isi Survei (bisa offline). Responden: QR/tautan/WhatsApp. Kiosk: tablet di ruang tunggu. Pantau progres di Tugas Tim.')}
        ${step(6, 'Validasi & analisis', 'Data Manager menandai Valid/Ditolak. Dashboard menampilkan IKM per unsur, fasilitas, unit dengan n dan %.')}
        ${step(7, 'Laporan & publikasi', 'Laporan Bab I–V (ringkas/lengkap) PDF/Word/Excel; dashboard publik & kode embed.')}
      </div>
      <div class="sec-title"><h3>Skip logic</h3></div><div class="card small"><table class="tbl">
        <tr><td><b>Tampil bersyarat</b></td><td>Pertanyaan/bagian/teks muncul hanya bila syarat terpenuhi (DAN/ATAU), mis. kehamilan bila jk = Perempuan dan umur 15–49.</td></tr>
        <tr><td><b>Lompat</b></td><td>Per pilihan jawaban (atau Ya/Tidak) lompat ke bagian lain atau langsung ke akhir; tiap bagian bisa punya "lanjut ke".</td></tr>
        <tr><td><b>Akhiri survei</b></td><td>Skrining: survei selesai dengan pesan khusus; respons berstatus "tidak memenuhi" dan tidak dihitung di IKM.</td></tr>
        <tr><td><b>Filter opsi</b></td><td>Pilihan tertentu hanya tampil bila syarat terpenuhi.</td></tr>
        <tr><td><b>Piping</b></td><td>Tulis <code>{id}</code> di teks untuk menampilkan jawaban sebelumnya; <code>{_unit}</code>, <code>{_faskes}</code> untuk konteks.</td></tr>
        <tr><td><b>Kolom hitung</b></td><td>Rumus otomatis, mis. <code>minggu_antara(hpht, _tanggal)</code>, IMT, skor total.</td></tr>
        <tr><td><b>Validasi</b></td><td>Aturan antarjawaban dengan pesan sendiri; plus min/maks angka, tanggal, jumlah centang.</td></tr>
        <tr><td><b>Variabel konteks</b></td><td>Fasilitas, unit, mode pengisian, tanggal, hari, jam.</td></tr></table>
        <p class="help">Jawaban di pertanyaan yang tersembunyi/terlewati otomatis dibuang. Pemeriksa logika di Form Builder menandai rujukan yang salah, lompatan mundur, rumus keliru, dan bagian yang tak terjangkau.</p></div>
      <div class="sec-title"><h3>Rumus IKM</h3></div><div class="card small">
        <p style="margin-top:0">NRR unsur = jumlah nilai ÷ jumlah responden yang menjawab.<br>NRR tertimbang = NRR × bobot (1/jumlah unsur; 9 unsur = 0,111).<br>IKM = Σ NRR tertimbang. Nilai konversi = IKM × 25.</p>
        <table class="tbl"><tr><th>Konversi</th><th>Mutu</th><th>Kinerja</th></tr><tr><td>88,31–100</td><td>A</td><td>Sangat Baik</td></tr><tr><td>76,61–88,30</td><td>B</td><td>Baik</td></tr><tr><td>65,00–76,60</td><td>C</td><td>Kurang Baik</td></tr><tr><td>25,00–64,99</td><td>D</td><td>Tidak Baik</td></tr></table></div>
      <div class="sec-title"><h3>Peran pengguna</h3></div><div class="card small">
        <p style="margin:0"><b>Super Admin</b> — menyetujui akun Koordinator & menetapkan paket/kuota, pesanan paket, pengaturan aplikasi, melihat semua proyek.<br><b>Project Koordinator</b> — membuat & mengelola proyek sendiri beserta timnya.<br><b>Anggota Tim</b> — bergabung ke proyek lewat undangan; perannya diatur per proyek: <i>Data Manager</i> (validasi, impor, laporan, tugas), <i>Enumerator</i> (isi survei offline, tugasnya sendiri), <i>Pengamat</i> (dashboard & laporan saja).<br><b>Responden</b> — mengisi via tautan/QR/kiosk tanpa login (bila pengisian publik aktif).</p></div>
    </div>`);
    $('#bt-tour').onclick = () => { Tour.reset(); localStorage.removeItem('skm_tour_mati'); location.hash = Session.proj ? '#/p/' + Session.proj : '#/'; };
  }
};

document.addEventListener('DOMContentLoaded', () => App.start());
