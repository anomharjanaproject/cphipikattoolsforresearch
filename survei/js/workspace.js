/* workspace.js — beranda paket layanan (publik), workspace proyek ala Trello/Asana, tugas tim, anggota & undangan */
const KONTAK = pesan => waAdmin(pesan); // semua tombol "Hubungi kami/admin" → WhatsApp admin
const tahap = id => Core.TAHAP.find(t => t.id === id) || Core.TAHAP[0];
/* Langkah proyek 0–4; aman walau server lama tidak mengirim "langkah" */
const langkahOf = p => { let n = Number(p && p.langkah); if (!isFinite(n)) n = Core.TAHAP.findIndex(t => t.id === (p && p.tahap)); return Math.min(Math.max(n || 0, 0), Core.TAHAP.length - 1); };
const SERVER_VERSI = '2.2';
const peranChip = p => `<span class="chip ${p === 'pemilik' ? '' : p === 'pengamat' ? 'gray' : 'info'}">${esc(Core.PROJ_ROLES[p] || p || '-')}</span>`;
const inisial = s => esc(String(s || '?').trim().split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase());

const WS = {
  /* =============== BERANDA PUBLIK: paket layanan =============== */
  async landing() {
    const s = App.pubSettings || {};
    App.view(`<div class="landing-hero lh2"><div class="wrap">
        <div class="lh-top">${UI.logo(s)}<div class="grow"></div><a class="btn sm glass" href="#/login">${I('lock')} Masuk</a></div>
        ${UI.appName(s)}
        <p class="lh-sub">Platform Survei Kepuasan Masyarakat untuk Puskesmas, klinik &amp; rumah sakit — form builder dengan skip logic, pengumpulan data offline, dashboard IKM, dan laporan lengkap otomatis.</p>
        <div class="lh-cta"><a class="btn lg white" href="#/paket/uji_coba">${I('gift')} Coba gratis 30 hari</a><a class="btn lg glass" href="#lp-paket" id="lp-lihat">Lihat paket</a></div>
        <div class="lh-stats"><div><b>9</b><span>unsur PermenPAN-RB 14/2017</span></div><div><b>Bab I–V</b><span>laporan otomatis</span></div><div><b>Offline</b><span>untuk enumerator</span></div></div>
      </div></div>
      <div class="wrap">
        <div class="landing-cards lc2">
          <button class="lc" id="l-isi"><div class="t-ico c1">${I('clip')}</div><div><h3>Isi Survei</h3><p>Beri penilaian layanan yang Anda terima</p></div></button>
          <button class="lc" id="l-dash"><div class="t-ico c3">${I('pie')}</div><div><h3>Hasil Survei</h3><p>Indeks Kepuasan Masyarakat terbuka</p></div></button>
        </div>
        <div class="sec-title" id="lp-paket"><h3>Paket layanan</h3><span class="small muted">ketuk untuk detail &amp; use case</span></div>
        <div class="pk-grid">${PAKET_URUT.map(k => WS.kartuPaket(k)).join('')}</div>
        <div class="sec-title"><h3>Semua paket sudah termasuk</h3></div>
        <div class="feat-grid">${[
          ['star', 'Template SKM standar', '9 unsur, skala 1–4, rumus IKM & mutu otomatis'],
          ['branch', 'Skip logic lengkap', 'Tampil/lompat bersyarat, piping, kolom hitung, penyaringan'],
          ['kanban', 'Workspace proyek', 'Papan tahap, tugas tim, PIC & tenggat'],
          ['doc', 'Laporan lengkap', 'Narasi analitis + literatur ilmiah, PDF/Word/Excel'],
          ['qr', 'Link, QR & kiosk', 'Responden mengisi tanpa login'],
          ['shield', 'Sesuai UU PDP', 'Persetujuan, data pribadi disamarkan di publik']
        ].map(f => `<div class="feat">${I(f[0])}<div><b>${f[1]}</b><span>${f[2]}</span></div></div>`).join('')}</div>
        <div id="lp-pub"></div>
        <div class="card mt2 kontak-card"><div class="grow"><b>Butuh penawaran khusus?</b><div class="small muted">Tim PUI-PT CPHI siap membantu menyesuaikan paket dengan kebutuhan instansi Anda.</div></div><a class="btn wa" target="_blank" rel="noopener" href="${esc(KONTAK('Saya ingin berkonsultasi tentang paket layanan survei kepuasan.'))}">${I('wa')} Hubungi admin</a></div>
        ${s.logo_mitra ? `<p class="center small muted mt2" style="margin-bottom:8px">Didukung oleh</p>${UI.mitra(s)}` : ''}
        <p class="center small muted mt2">Data responden dilindungi sesuai UU No. 27 Tahun 2022 tentang Pelindungan Data Pribadi.</p></div>`, false);
    $('#lp-lihat').onclick = e => { e.preventDefault(); $('#lp-paket').scrollIntoView({ behavior: 'smooth' }); };
    $$('[data-pk]').forEach(c => c.onclick = () => location.hash = '#/paket/' + c.dataset.pk);
    let pub = [];
    try { pub = await API.call('publicProjects'); } catch (e) { }
    if (pub.length) $('#lp-pub').innerHTML = `<div class="sec-title"><h3>Survei terbuka untuk umum</h3></div><div class="list">${pub.map(p => `<div class="li" style="cursor:default"><div class="li-ico" style="background:${esc(p.warna)}22;color:${esc(p.warna)}">${I('folder')}</div><div class="grow"><div class="li-t">${esc(p.nama)}</div><div class="row wrap mt" style="gap:6px">${p.isi.map(f => `<a class="chip" href="#/f/${f.id}">${I('clip')} Isi survei${p.isi.length > 1 ? ': ' + esc(f.judul) : ''}</a>`).join('')}${p.dashboard.map(f => `<a class="chip ok" href="#/pd/${f.id}">${I('pie')} Hasil</a>`).join('')}</div></div></div>`).join('')}</div>`;
    const pick = kind => {
      const list = [];
      pub.forEach(p => (kind === 'isi' ? p.isi : p.dashboard).forEach(f => list.push(Object.assign({ proyek: p.nama }, f))));
      if (!list.length) { UI.toast(kind === 'isi' ? 'Belum ada survei yang dibuka untuk umum' : 'Belum ada dashboard publik'); return; }
      const go = id => location.hash = (kind === 'isi' ? '#/f/' : '#/pd/') + id;
      if (list.length === 1) return go(list[0].id);
      const sh = UI.sheet(`<div class="list">${list.map(f => `<div class="li" data-id="${f.id}"><div class="li-ico c1">${I(kind === 'isi' ? 'clip' : 'pie')}</div><div class="grow"><div class="li-t">${esc(f.judul)}</div><div class="li-s">${esc(f.proyek)}</div></div>${I('chev', 'chev')}</div>`).join('')}</div>`, { title: 'Pilih survei' });
      $$('[data-id]', sh).forEach(x => x.onclick = () => { sh.remove(); go(x.dataset.id); });
    };
    $('#l-isi').onclick = () => pick('isi');
    $('#l-dash').onclick = () => pick('dash');
  },

  kartuPaket(k, kecil) {
    const p = Core.PAKET[k], inf = PAKET_INFO[k];
    return `<div class="pk-card ${k === 'puskesmas_inti' ? 'hot' : ''}" data-pk="${k}">
      <div class="pk-head" style="background:linear-gradient(135deg,${inf.warna[0]},${inf.warna[1]})">${I(inf.ico, 'pk-bg')}<span class="pk-badge">${esc(inf.label)}</span><h4>${esc(p.nama)}</h4>
        <div class="pk-price">${hargaPaket(p)}${p.harga ? `<small>/${esc(p.satuan)}</small>` : p.harga === 0 ? `<small>${esc(p.satuan)}</small>` : ''}</div></div>
      <div class="pk-body"><p>${esc(inf.tagline)}</p>${kecil ? '' : `<ul>${inf.fitur.slice(0, 4).map(f => `<li>${I('check')}${esc(f)}</li>`).join('')}</ul>`}<span class="pk-more">Detail &amp; use case ${I('chev')}</span></div></div>`;
  },

  /* =============== DAFTAR & DETAIL PAKET =============== */
  tabelTarif(k) {
    const inf = PAKET_INFO[k];
    if (inf.segmen === 'puskesmas') return `<div class="card"><h3 class="h3">Tarif SKM Dalam Gedung</h3><p class="small muted" style="margin:4px 0 8px">Berdasarkan jumlah sampel dan jenis laporan yang disepakati.</p>
      <table class="tbl tarif"><tr><th>Jumlah sampel</th><th class="${k === 'puskesmas_inti' ? 'sel' : ''}">Laporan inti</th><th class="${k === 'puskesmas_lengkap' ? 'sel' : ''}">Laporan lengkap</th></tr>
      ${TARIF.puskesmas.map(r => `<tr><td>${r[1] === null ? '> ' + (r[0] - 1) : r[0] + '–' + r[1]}</td><td class="${k === 'puskesmas_inti' ? 'sel' : ''}">${rp(r[2])}</td><td class="${k === 'puskesmas_lengkap' ? 'sel' : ''}">${rp(r[3])}</td></tr>`).join('')}</table>
      <p class="small" style="margin:10px 0 0"><b>Cakupan laporan inti:</b> ${esc(CAKUPAN_INTI)}</p></div>
      <div class="card"><h3 class="h3">Tarif tambahan (add-on)</h3><table class="tbl tarif mt"><tr><th>Layanan</th><th>Asumsi sampel</th><th>Tarif</th></tr>${TARIF.tambahan.map(t => `<tr><td><b>${esc(t.nama)}</b><div class="small muted">${esc(t.ket)}</div></td><td>${esc(t.sampel)}</td><td>${rp(t.harga)}</td></tr>`).join('')}</table></div>`;
    if (inf.segmen === 'rs') return `<div class="card"><h3 class="h3">Kisaran tarif per periode survei</h3><table class="tbl tarif mt"><tr><th>Jumlah responden per periode</th><th>Usulan tarif paket SKM</th></tr>
      ${TARIF.rs.map(r => `<tr><td>${r[1] === null ? 'Lebih dari 2.000' : r[0] === 1 ? 'Hingga 400' : r[0].toLocaleString('id-ID') + '–' + r[1].toLocaleString('id-ID')}</td><td>${r[4] || `Rp${fmtJuta(r[2])}–${fmtJuta(r[3])} juta`}</td></tr>`).join('')}</table></div>
      <div class="card"><h3 class="h3">Dasar penetapan nilai penawaran</h3><table class="tbl mt">${DASAR_RS.map(d => `<tr><td style="width:34%"><b>${esc(d[0])}</b></td><td class="small">${esc(d[1])}</td></tr>`).join('')}</table></div>`;
    return '';
  },
  kalkulator(k) {
    const seg = PAKET_INFO[k].segmen;
    if (!seg) return '';
    return `<div class="card kalk" id="kalk"><h3 class="h3">${I('chart')} Hitung perkiraan biaya</h3>
      <div class="row mt" style="gap:8px;align-items:flex-end"><div class="field grow" style="margin:0"><label>Jumlah ${seg === 'rs' ? 'responden' : 'sampel'}</label><input class="inp" type="number" min="1" id="kl-n" value="${seg === 'rs' ? 400 : 200}"></div>
        <div class="field grow" style="margin:0"><label>atau jumlah kunjungan/periode</label><input class="inp" type="number" min="1" id="kl-pop" placeholder="mis. 9000"></div></div>
      <div class="help" id="kl-pophelp">Isi jumlah kunjungan untuk menghitung sampel minimum (Krejcie & Morgan).</div>
      ${seg === 'puskesmas' ? `<div class="seg mt" id="kl-lap"><button data-v="inti" class="${k === 'puskesmas_inti' ? 'on' : ''}">Laporan inti</button><button data-v="lengkap" class="${k === 'puskesmas_lengkap' ? 'on' : ''}">Laporan lengkap</button></div>
        <div class="mt">${TARIF.tambahan.map(t => `<label class="opt multi" data-ad="${t.id}"><span class="dot"></span><span class="grow">${esc(t.nama)} <span class="small muted">(${esc(t.sampel)})</span></span><b class="small">+ ${rp(t.harga)}</b></label>`).join('')}</div>` : ''}
      <div class="kalk-hasil" id="kl-out"></div><p class="small muted" style="margin:6px 0 0">Perkiraan, belum termasuk pajak. Nilai akhir ditetapkan dalam penawaran resmi.</p></div>`;
  },
  bindKalkulator(k, onChange) {
    const seg = PAKET_INFO[k].segmen; if (!seg) return () => '';
    let lap = k === 'puskesmas_lengkap' ? 'lengkap' : 'inti'; const add = new Set();
    const hitung = () => {
      const n = +$('#kl-n').value || 0;
      let teks, html;
      if (seg === 'rs') { const t = tarifRS(n); teks = `${fmt.n(n)} responden: ${t.teks}`; html = `<div class="kh-l">${fmt.n(n)} responden · kelompok ${esc(t.tier)}</div><div class="kh-v">${esc(t.teks)}</div>`; }
      else {
        const t = tarifPuskesmas(n, lap === 'lengkap'); let total = t.harga; const rinci = [`SKM dalam gedung (${t.tier} sampel, laporan ${lap}): ${rp(t.harga)}`];
        TARIF.tambahan.forEach(a => { if (add.has(a.id)) { total += a.harga; rinci.push(`${a.nama}: ${rp(a.harga)}`); } });
        teks = rinci.join('; ') + ' — total ' + rp(total);
        html = `<div class="kh-l">${rinci.map(esc).join('<br>')}</div><div class="kh-v">${rp(total)}</div>`;
      }
      $('#kl-out').innerHTML = html; WS._estimasi = teks; if (onChange) onChange(lap);
      const wa = $('#pk-wa'); if (wa) wa.href = KONTAK('Saya tertarik dengan paket ' + Core.PAKET[k].nama + '. Perkiraan dari kalkulator: ' + teks + '.');
      return teks;
    };
    $('#kl-n').oninput = hitung;
    $('#kl-pop').oninput = e => { const s = Core.sampelKrejcie(e.target.value); if (s) { $('#kl-n').value = s; $('#kl-pophelp').innerHTML = `Sampel minimum untuk ${fmt.n(+e.target.value)} kunjungan: <b>${fmt.n(s)}</b>`; } hitung(); };
    $$('#kl-lap button').forEach(b => b.onclick = () => { lap = b.dataset.v; $$('#kl-lap button').forEach(x => x.classList.toggle('on', x === b)); hitung(); });
    $$('[data-ad]').forEach(o => o.onclick = e => { e.preventDefault(); add.has(o.dataset.ad) ? add.delete(o.dataset.ad) : add.add(o.dataset.ad); o.classList.toggle('on'); hitung(); });
    hitung();
    return () => lap;
  },
  paket(parts) {
    const k = parts[1];
    if (!k) { // daftar semua paket (juga untuk pengguna yang sudah masuk)
      App.view(UI.topbar('Paket Layanan 2027') + `<div class="wrap mt"><p class="muted" style="margin-top:0">Pilih paket untuk melihat rincian tarif, contoh penggunaan, dan menghitung perkiraan biaya.</p>
        <div class="pk-grid">${PAKET_URUT.map(x => WS.kartuPaket(x)).join('')}</div><p class="small muted center mt2">Harga belum termasuk pajak.</p></div>`);
      $$('[data-pk]').forEach(c => c.onclick = () => location.hash = '#/paket/' + c.dataset.pk);
      return;
    }
    const p = Core.PAKET[k], inf = PAKET_INFO[k];
    if (!p || !inf) { location.hash = '#/paket'; return; }
    const lim = v => v ? fmt.n(v) : 'Tanpa batas';
    const s = App.pubSettings || {};
    App.view(`<div class="pk-hero" style="background:linear-gradient(140deg,${inf.warna[0]},${inf.warna[1]})"><div class="wrap narrow">
        <div class="row"><button class="ibtn" style="color:#fff" onclick="App.back()">${I('back')}</button><div class="grow"></div>${Session.user ? '' : `<a class="btn sm glass" href="#/login">Masuk</a>`}</div>
        ${I(inf.ico, 'pk-hero-ico')}<span class="pk-badge">${esc(inf.label)}</span><h1>${esc(p.nama)}</h1><p>${esc(inf.tagline)}</p>
        <div class="pk-price big">${hargaPaket(p)}${p.harga ? `<small> / ${esc(p.satuan)}</small>` : p.harga === 0 ? `<small> · ${esc(p.satuan)}</small>` : ''}</div>${p.harga ? '<div class="small" style="opacity:.85">belum termasuk pajak</div>' : ''}</div></div>
      <div class="wrap narrow">
        <div class="card pk-cta">${k === 'uji_coba' ? `<a class="btn lg block" href="#/daftar?paket=uji_coba">${I('rocket')} Mulai uji coba gratis</a>` : `<button class="btn lg block" id="pk-pesan">${I('cart')} ${p.harga === null ? 'Minta penawaran' : 'Pesan paket ini'}</button>`}
          <a class="btn wa line block mt" target="_blank" rel="noopener" id="pk-wa" href="${esc(KONTAK('Saya tertarik dengan paket ' + p.nama + '.'))}">${I('wa')} Hubungi admin via WhatsApp</a></div>
        ${WS.kalkulator(k)}
        <div class="card"><h3 class="h3">Cocok untuk</h3><p class="muted" style="margin:6px 0 0">${esc(inf.untuk)}</p></div>
        <div class="card"><h3 class="h3">Yang Anda dapatkan</h3><ul class="pk-list">${inf.fitur.map(f => `<li>${I('check')}${esc(f)}</li>`).join('')}${inf.tidak.map(f => `<li class="no">${I('x')}${esc(f)}</li>`).join('')}</ul></div>
        ${WS.tabelTarif(k)}
        ${p.harga ? `<div class="card"><h3 class="h3">Ketentuan harga</h3><ul class="pk-list mt">${(inf.segmen === 'rs' ? KETENTUAN.slice(0, 2) : KETENTUAN).map(t => `<li>${I('check')}${esc(t)}</li>`).join('')}</ul></div>` : ''}
        <div class="card"><h3 class="h3">Fitur aplikasi pada paket ini</h3><table class="tbl mt"><tr><td>Proyek survei</td><td><b>${lim(p.proyek)}</b>${p.proyek ? ' per ' + esc(p.satuan === '30 hari' ? 'masa uji coba' : 'periode') : ''}</td></tr><tr><td>Fasilitas per proyek</td><td><b>${lim(p.fasilitas)}</b></td></tr><tr><td>Respons</td><td><b>${lim(p.respons)}</b></td></tr>
          <tr><td>Mode pengisian</td><td>${p.mode.map(m => ({ responden: 'Link/QR', kiosk: 'Kiosk', enumerator: 'Enumerator offline' })[m]).join(', ')}</td></tr>
          <tr><td>Enumerator CPHI</td><td>${p.enumerator_cphi ? '✔ Termasuk' : '—'}</td></tr><tr><td>Laporan di aplikasi</td><td>${p.laporan_lengkap ? 'Ringkas & Lengkap' : 'Ringkas (inti)'}</td></tr><tr><td>Dashboard publik & embed</td><td>${p.dashboard_publik ? '✔' : '—'}</td></tr><tr><td>Impor data platform lain</td><td>${p.impor ? '✔' : '—'}</td></tr><tr><td>Anggota tim proyek</td><td>Tanpa batas</td></tr></table></div>
        <div class="sec-title"><h3>Contoh penggunaan</h3></div>
        ${inf.kasus.map((c, i) => `<div class="card uc"><div class="uc-n" style="background:${inf.warna[0]}">${i + 1}</div><div><b>${esc(c.judul)}</b><p>${esc(c.isi)}</p></div></div>`).join('')}
        <div class="sec-title"><h3>Alur kerja</h3></div>
        <div class="card"><ol class="steps">${inf.alur.map(a => `<li>${esc(a)}</li>`).join('')}</ol></div>
        ${inf.faq.length ? `<div class="sec-title"><h3>Pertanyaan umum</h3></div><div class="card">${inf.faq.map(f => `<details class="faq"><summary>${esc(f[0])}</summary><p>${esc(f[1])}</p></details>`).join('')}</div>` : ''}
        <div class="sec-title"><h3>Paket lain</h3></div>
        <div class="pk-scroll">${PAKET_URUT.filter(x => x !== k).map(x => WS.kartuPaket(x, true)).join('')}</div>
        <p class="center small muted mt2">${esc(UI.appShort(s))} · PUI-PT CPHI Universitas Udayana</p></div>`, !!Session.user);
    $$('[data-pk]').forEach(c => c.onclick = () => location.hash = '#/paket/' + c.dataset.pk);
    WS._estimasi = '';
    const lapNow = WS.bindKalkulator(k);
    const b = $('#pk-pesan'); if (b) b.onclick = () => { let kk = k; if (PAKET_INFO[k].segmen === 'puskesmas') kk = lapNow() === 'lengkap' ? 'puskesmas_lengkap' : 'puskesmas_inti'; WS.pesan(kk, WS._estimasi); };
  },

  pesan(k, estimasi) {
    const u = Session.user || {};
    const s = UI.sheet(`<form id="o-f"><p class="small muted" style="margin-top:0">Paket <b>${esc(Core.PAKET[k].nama)}</b>. Tim kami akan menghubungi Anda untuk penawaran & aktivasi.</p>
      <div class="field"><label>Nama *</label><input class="inp" id="o-n" required value="${esc(u.nama || '')}"></div>
      <div class="field"><label>Instansi / fasilitas *</label><input class="inp" id="o-i" required value="${esc(u.instansi || '')}" placeholder="mis. Puskesmas Kota Maju"></div>
      <div class="row" style="gap:8px"><div class="field grow"><label>Email</label><input class="inp" type="email" id="o-e" value="${esc(u.email || '')}"></div><div class="field grow"><label>HP / WhatsApp *</label><input class="inp" type="tel" id="o-t" required></div></div>
      ${estimasi ? `<div class="card small" style="background:var(--pri-soft);box-shadow:none;margin-bottom:12px"><b>Perkiraan Anda:</b> ${esc(estimasi)}</div>` : ''}
      <div class="field"><label>Kebutuhan</label><textarea class="inp" id="o-p" rows="3" placeholder="Jumlah unit layanan, jadwal survei, jenis kuesioner (SKM/SPZI/kepuasan pegawai)…"></textarea></div>
      <input type="text" id="o-web" tabindex="-1" autocomplete="off" aria-hidden="true" class="hp">
      <div class="err hidden" id="o-err"></div><button class="btn lg block" type="submit">${I('cart')} Kirim pesanan</button></form>`, { title: 'Pesan paket' });
    $('#o-f', s).onsubmit = async ev => {
      ev.preventDefault();
      try {
        await API.call('order', { paket: k, nama: $('#o-n', s).value, instansi: $('#o-i', s).value, email: $('#o-e', s).value, telepon: $('#o-t', s).value, pesan: (estimasi ? '[Perkiraan: ' + estimasi + '] ' : '') + $('#o-p', s).value, website: $('#o-web', s).value });
        $('.sheet-body', s).innerHTML = `<div class="thanks" style="padding:16px 4px"><div class="big">${I('check')}</div><h2>Pesanan terkirim</h2><p class="muted">Terima kasih. Tim PUI-PT CPHI akan menghubungi Anda dalam 1–2 hari kerja.</p><a class="btn wa block mt" target="_blank" rel="noopener" href="${esc(KONTAK('Saya baru saja mengirim pesanan paket ' + Core.PAKET[k].nama + ' atas nama ' + $('#o-n', s).value + ' (' + $('#o-i', s).value + ').' + (estimasi ? ' Perkiraan: ' + estimasi + '.' : '')))}">${I('wa')} Konfirmasi ke admin via WhatsApp</a></div>`;
      } catch (e) { const er = $('#o-err', s); er.textContent = e.message; er.classList.remove('hidden'); }
    };
  },

  /* =============== UNDANGAN =============== */
  async undangan(parts) {
    const tok = parts[1];
    App.view(UI.loader('Memeriksa undangan…'), false);
    let inv;
    try { inv = await API.call('inviteInfo', { token: tok }); }
    catch (e) { App.view(`<div class="wrap narrow mt2"><div class="card">${UI.empty(e.message, 'x')}<a class="btn block" href="#/">Ke beranda</a></div></div>`, false); return; }
    const s = inv.settings || {};
    if (Session.user) {
      App.view(`<div class="wrap narrow mt2"><div class="card center">${UI.logo(s)}<h2 class="mt">Bergabung ke proyek</h2><p><b>${esc(inv.project.nama)}</b><br><span class="muted">sebagai</span> ${peranChip(inv.peran)}</p><p class="small muted">Diundang oleh ${esc(inv.pengundang)}</p>
        <button class="btn lg block" id="iv-ok">${I('check')} Terima undangan</button><a class="btn line block mt" href="#/">Nanti saja</a></div></div>`, false);
      $('#iv-ok').onclick = async () => {
        try { const r = await API.call('inviteAccept', { token: tok }); UI.toast('Anda bergabung ke proyek', 'ok'); location.hash = '#/p/' + r.project_id; }
        catch (e) { UI.toast(e.message, 'bad'); }
      };
      return;
    }
    App.view(`<div class="landing-hero" style="padding-bottom:70px"><div class="wrap">${UI.logo(s)}<h1>Undangan Proyek</h1><p>${esc(inv.pengundang)} mengundang Anda</p></div></div>
      <div class="wrap narrow"><div class="card center" style="margin-top:-46px"><h3>${esc(inv.project.nama)}</h3>${inv.project.deskripsi ? `<p class="small muted">${esc(inv.project.deskripsi)}</p>` : ''}<p>Peran: ${peranChip(inv.peran)}</p>
        <a class="btn lg block" href="#/daftar?inv=${encodeURIComponent(tok)}${inv.email ? '&email=' + encodeURIComponent(inv.email) : ''}">${I('user')} Daftar & bergabung</a>
        <a class="btn line block mt" href="#/login?inv=${encodeURIComponent(tok)}">Sudah punya akun? Masuk</a>
        <p class="help">Akun yang didaftarkan melalui undangan langsung aktif tanpa menunggu persetujuan.</p></div></div>`, false);
  },

  /* =============== WORKSPACE: daftar proyek =============== */
  view: localStorage.getItem('skm_wsview') === 'papan' ? 'papan' : 'kartu',
  async home() {
    const u = Session.user;
    const sa = u.role === 'superadmin', ko = u.role === 'koordinator' || sa;
    const nama = String(u.nama || u.email).split(/\s|—/)[0];
    App.view(`<div class="hero hero-ramah"><div class="wrap"><div class="hero-top">${UI.logo(App.pubSettings)}<div class="grow"><div class="name">Halo, ${esc(nama)}!</div><div class="hello">Mau mengerjakan apa hari ini?</div></div>
      <a href="#/profil" class="avatar">${inisial(u.nama || u.email)}</a></div></div></div>
      <div class="wrap"><div id="w-aksi" class="aksi-besar">${UI.loader()}</div>
      ${sa ? `<div class="sec-title"><h3>Admin aplikasi</h3></div><div class="tiles" style="grid-template-columns:repeat(4,1fr)">
        <a class="tile" href="#/pengguna"><div class="t-ico c5">${I('users')}</div><div class="t-lbl">Akun Pengguna</div><span class="badge hidden" data-pend></span></a>
        <a class="tile" href="#/pesanan"><div class="t-ico c3">${I('cart')}</div><div class="t-lbl">Pesanan Paket</div><span class="badge hidden" data-ord></span></a>
        <a class="tile" href="#/pengaturan"><div class="t-ico c9">${I('gear')}</div><div class="t-lbl">Pengaturan</div></a>
        <a class="tile" href="#/paket"><div class="t-ico c7">${I('gift')}</div><div class="t-lbl">Paket Layanan</div></a></div>` : ''}
      <div class="sec-title"><h3>${sa ? 'Semua proyek' : 'Proyek saya'}</h3><div class="seg sm txt" id="w-v"><button data-v="kartu" class="${this.view === 'kartu' ? 'on' : ''}">Daftar</button><button data-v="papan" class="${this.view === 'papan' ? 'on' : ''}">Per langkah</button></div></div>
      <div id="w-body">${UI.loader()}</div>
      <div class="wallet mt" id="w-sum"></div>
      ${ko ? '' : `<div class="card small mt" style="background:var(--pri-soft);box-shadow:none">Ingin membuat survei sendiri? <a href="#/paket"><b>Lihat paket</b></a> untuk menjadi Project Koordinator.</div>`}
      <div style="height:70px"></div></div>${ko ? `<button class="fab-new" id="w-new">${I('plus')} Proyek baru</button>` : ''}`);
    $$('#w-v button').forEach(b => b.onclick = () => { this.view = b.dataset.v; localStorage.setItem('skm_wsview', this.view); WS.home(); });
    const nb = $('#w-new'); if (nb) nb.onclick = () => WS.editProyek();
    const ck = 'skm_mp_' + u.email;
    let cache = null; try { cache = JSON.parse(localStorage.getItem(ck) || 'null'); } catch (e) { }
    if (cache) WS.isiHome(cache, u);            // tampil seketika dari data tersimpan
    let d;
    try { d = await API.call('myProjects'); try { localStorage.setItem(ck, JSON.stringify(d)); } catch (e) { } }
    catch (e) { if (!cache) { $('#w-body').innerHTML = `<div class="card">${UI.empty(e.message, 'x')}</div>`; $('#w-aksi').innerHTML = ''; } else UI.toast('Memakai data tersimpan: ' + e.message, 'bad'); return; }
    if ((location.hash.replace(/^#\/?/, '') || '') !== '' || $('.tour')) return; // pengguna sudah pindah halaman / sedang tur
    WS.isiHome(d, u);
    if (sa) {
      API.call('users').then(us => { const n = us.filter(x => x.status === 'menunggu').length; $$('[data-pend]').forEach(b => { b.textContent = n; b.classList.toggle('hidden', !n); }); }).catch(() => { });
      API.call('orders').then(os => { const n = os.filter(x => x.status === 'baru').length; $$('[data-ord]').forEach(b => { b.textContent = n; b.classList.toggle('hidden', !n); }); }).catch(() => { });
    }
  },

  isiHome(d, u) {
    const sa = u.role === 'superadmin', ko = u.role === 'koordinator' || sa;
    if (!$('#w-body')) return;
    const list = d.projects.filter(p => !p.arsip), arsip = d.projects.filter(p => p.arsip);
    const k = d.kuota, tugasSaya = list.reduce((a, p) => a + p.tugas_saya, 0);
    /* Aksi besar: lanjutkan proyek terakhir, tugasku, buat proyek */
    const last = list.find(p => p.id === localStorage.getItem('skm_proj_last')) || list.find(p => langkahOf(p) < 4) || list[0];
    const aksi = [];
    if (last) { const lk = langkahOf(last), t = Core.TAHAP[lk]; aksi.push(`<a class="ab ab-pri" href="#/p/${last.id}" style="--pc:${esc(last.warna)}">${I('rocket')}<div class="grow"><b>Lanjutkan proyek</b><span>${esc(last.nama)}</span><span class="ab-step">${lk === 4 ? 'Survei selesai' : `Langkah ${lk + 1} dari 5 · ${esc(t.panjang)}`}</span></div>${I('chev', 'chev')}</a>`); }
    if (tugasSaya) { const pt = list.find(p => p.tugas_saya); aksi.push(`<a class="ab" href="#/p/${pt.id}" data-tugas="${pt.id}">${I('task')}<div class="grow"><b>Tugasku</b><span>${tugasSaya} tugas belum selesai</span></div>${I('chev', 'chev')}</a>`); }
    if (ko) aksi.push(`<button class="ab" id="ab-new">${I('plus')}<div class="grow"><b>Buat proyek baru</b><span>Mulai survei baru dalam 5 langkah mudah</span></div>${I('chev', 'chev')}</button>`);
    $('#w-aksi').innerHTML = aksi.join('') || '';
    const an = $('#ab-new'); if (an) an.onclick = () => WS.editProyek();
    $$('[data-tugas]').forEach(x => x.onclick = e => { e.preventDefault(); Session.setProj(x.dataset.tugas); location.hash = '#/tugas'; });
    $('#w-sum').innerHTML = `<div class="w-item"><div class="w-val">${list.length}</div><div class="w-lbl">Proyek</div></div>
      <div class="w-item"><div class="w-val">${fmt.n(list.reduce((a, p) => a + p.respons, 0))}</div><div class="w-lbl">Jawaban masuk</div></div>
      <div class="w-item"><div class="w-val">${tugasSaya}</div><div class="w-lbl">Tugasku</div></div>
      ${u.role === 'koordinator' ? `<div class="w-full"><span class="chip">${esc(k.nama)}</span><div class="grow small">Boleh membuat <b>${k.proyek || 'tak terbatas'}</b> proyek · sudah dipakai ${d.dimiliki}${k.berakhir ? ' · berlaku s.d. ' + fmt.date(k.berakhir) : ''}</div></div>` : ''}`;
    if (!DEMO && ko && d.versi !== SERVER_VERSI && !$('#w-versi')) $('#w-aksi').insertAdjacentHTML('beforebegin', `<div class="card small" id="w-versi" style="background:#fef3c7;box-shadow:none;margin-top:-20px;position:relative;z-index:3"><b>Server Apps Script belum diperbarui.</b> Salin ulang Core.gs & Server.gs terbaru, lalu Deploy → Manage deployments → Edit → <i>New version</i>. Aplikasi tetap berjalan, tetapi beberapa fitur baru belum aktif.</div>`);
    const body = $('#w-body');
    if (!list.length) {
      body.innerHTML = `<div class="card center">${I('folder', 'big-ico')}<h3>Belum ada proyek</h3><p class="muted">${ko ? 'Proyek adalah wadah untuk satu kegiatan survei. Yuk buat yang pertama!' : 'Minta Koordinator mengirimkan tautan undangan kepadamu.'}</p>${ko ? `<button class="btn lg block" onclick="WS.editProyek()">${I('plus')} Buat proyek pertama</button>` : ''}</div>`;
    } else if (this.view === 'papan') {
      body.innerHTML = `<div class="kanban">${Core.TAHAP.map((t, i) => { const ps = list.filter(p => langkahOf(p) === i); return `<div class="kb-col"><div class="kb-h"><span class="num-c" style="background:${t.warna}">${i + 1}</span>${esc(t.nama)}<span class="kb-n">${ps.length}</span></div><div class="kb-list">${ps.map(p => WS.kartuProyek(p, true)).join('') || '<div class="kb-empty">—</div>'}</div></div>`; }).join('')}</div>`;
    } else {
      body.innerHTML = `<div class="pj-grid">${list.map(p => WS.kartuProyek(p)).join('')}</div>`;
    }
    if (arsip.length) body.insertAdjacentHTML('beforeend', `<details class="mt"><summary class="small muted" style="cursor:pointer">Arsip (${arsip.length})</summary><div class="pj-grid mt">${arsip.map(p => WS.kartuProyek(p)).join('')}</div></details>`);
    $$('.pj-card', body).forEach(c => c.onclick = () => location.hash = '#/p/' + c.dataset.id);
  },

  kartuProyek(p, mini) {
    const L = langkahOf(p), t = Core.TAHAP[L];
    const peranTeks = { pemilik: 'Koordinator', datamanager: 'Data Manager', enumerator: 'Enumerator', pengamat: 'Pengamat' }[p.peran] || '';
    return `<div class="pj-card" data-id="${p.id}" style="--pc:${esc(p.warna || '#0572b5')}">
      <div class="pj-top"><span class="pj-dot"></span><div class="grow pj-name">${esc(p.nama)}</div>${p.isi_publik ? '' : `<span title="Hanya anggota">${I('lock', 'mini-ico')}</span>`}</div>
      <div class="mini-step">${Core.TAHAP.map((x, i) => `<i class="${i < L || L === 4 ? 'done' : i === L ? 'now' : ''}" style="--tc:${x.warna}"></i>`).join('')}</div>
      <div class="pj-langkah" style="color:${t.warna}">${L === 4 ? I('check') + ' Selesai' : `Langkah ${L + 1} dari 5 · ${esc(t.panjang)}`}</div>
      ${mini ? '' : `<div class="pj-stats"><span>${I('chart')} ${fmt.n(p.respons)}${p.target ? ' / ' + fmt.n(p.target) : ''} jawaban</span><span>${I('users')} ${p.anggota} orang</span>${p.tugas_saya ? `<span class="warnc">${I('task')} ${p.tugas_saya} tugasku</span>` : ''}</div>
      <div class="pj-foot"><span class="small muted">Kamu: ${esc(peranTeks)}</span><span class="btn sm">Buka ${I('chev')}</span></div>`}</div>`;
  },

  /* Drag & drop sederhana (HTML5) untuk desktop */
  dnd(root, itemSel, colSel, onDrop, canDrag) {
    let drag = null;
    $$(itemSel, root).forEach(el => {
      if (canDrag && !canDrag(el)) { el.removeAttribute('draggable'); return; }
      el.addEventListener('dragstart', e => { drag = el; el.classList.add('dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', el.dataset.id); });
      el.addEventListener('dragend', () => { el.classList.remove('dragging'); $$(colSel, root).forEach(c => c.classList.remove('over')); });
    });
    $$(colSel, root).forEach(col => {
      col.addEventListener('dragover', e => { if (!drag) return; e.preventDefault(); col.classList.add('over'); });
      col.addEventListener('dragleave', () => col.classList.remove('over'));
      col.addEventListener('drop', e => { e.preventDefault(); col.classList.remove('over'); if (drag && drag.closest(colSel) !== col) onDrop(drag.dataset.id, col.dataset.col); drag = null; });
    });
  },

  editProyek(p) {
    const baru = !p; p = p || { warna: '#0572b5', isi_publik: true, dashboard_publik: false, tahap: 'persiapan' };
    const pk = baru ? Core.paket((Session.user.kuota || {}).paket) : (Master.data.paket || Core.paket(p.paket));
    const WARNA = ['#0572b5', '#0891b2', '#059669', '#65a30d', '#d97706', '#dc2626', '#be185d', '#7c3aed', '#475569'];
    const s = UI.sheet(`<div class="field"><label>Nama proyek *</label><input class="inp" id="pj-n" value="${esc(p.nama || '')}" placeholder="mis. SKM Puskesmas Semester I 2027"></div>
      <div class="field"><label>Deskripsi</label><textarea class="inp" id="pj-d" rows="2">${esc(p.deskripsi || '')}</textarea></div>
      <div class="field"><label>Warna</label><div class="row wrap" id="pj-w" style="gap:8px">${WARNA.map(w => `<button type="button" class="swatch ${p.warna === w ? 'on' : ''}" data-w="${w}" style="background:${w}"></button>`).join('')}</div></div>
      <div class="field"><label>Langkah saat ini</label><select class="inp" id="pj-t">${Core.TAHAP.map((t, i) => `<option value="${t.id}" ${p.tahap === t.id ? 'selected' : ''}>${i + 1}. ${esc(t.panjang)}</option>`).join('')}</select><div class="help">Biasanya berpindah otomatis. Ubah di sini hanya bila perlu.</div></div>
      <div class="sec-title" style="margin:14px 0 6px"><h3 style="font-size:14px">Visibilitas</h3></div>
      <label class="switch"><span><b>Pengisian publik</b><br><span class="small muted">Siapa pun dengan link/QR dapat mengisi survei aktif. Matikan bila hanya petugas proyek yang mengisi.</span></span><input type="checkbox" id="pj-ip" ${p.isi_publik ? 'checked' : ''}></label>
      <label class="switch"><span><b>Dashboard publik</b><br><span class="small muted">${pk.dashboard_publik ? 'Hasil agregat tampil di beranda publik & dapat di-embed.' : 'Tidak tersedia pada paket ' + esc(pk.nama) + '.'}</span></span><input type="checkbox" id="pj-dp" ${p.dashboard_publik ? 'checked' : ''} ${pk.dashboard_publik || Session.is('superadmin') ? '' : 'disabled'}></label>
      <p class="help">Data proyek (form, respons, laporan) hanya dapat dibuka oleh anggota yang Anda tambahkan.</p>
      <details class="mt"><summary class="small" style="cursor:pointer;font-weight:700">Kop & penandatangan laporan</summary><div class="help">Kosongkan untuk memakai pengaturan umum aplikasi.</div>
        ${[['instansi', 'Nama instansi (baris kop)'], ['alamat', 'Alamat'], ['kota', 'Kabupaten/Kota'], ['telepon', 'Telepon'], ['email', 'Email'], ['website', 'Website'], ['kepala_dinas', 'Nama penandatangan (Kepala)'], ['nip_kepala_dinas', 'NIP penandatangan']].map(f => `<div class="field"><label>${f[1]}</label><input class="inp" data-kop="${f[0]}" value="${esc((p.kop || {})[f[0]] || '')}"></div>`).join('')}</details>
      ${baru ? '' : `<label class="switch"><span><b>Arsipkan</b><br><span class="small muted">Proyek disembunyikan dari daftar & tidak menerima respons publik; kuota proyek dikembalikan.</span></span><input type="checkbox" id="pj-ar" ${p.arsip ? 'checked' : ''}></label>`}
      <div class="row mt">${baru ? '' : `<button class="btn danger" id="pj-del">${I('trash')}</button>`}<button class="btn grow" id="pj-ok">${baru ? 'Buat proyek' : 'Simpan'}</button></div>`, { title: baru ? 'Proyek baru' : 'Pengaturan proyek' });
    let warna = p.warna;
    $$('[data-w]', s).forEach(b => b.onclick = () => { warna = b.dataset.w; $$('[data-w]', s).forEach(x => x.classList.toggle('on', x === b)); });
    $('#pj-ok', s).onclick = async () => {
      const row = { id: p.id, nama: $('#pj-n', s).value.trim(), deskripsi: $('#pj-d', s).value, warna, tahap: $('#pj-t', s).value, isi_publik: $('#pj-ip', s).checked, dashboard_publik: $('#pj-dp', s).checked };
      if (!baru) row.arsip = $('#pj-ar', s).checked;
      row.kop = {}; $$('[data-kop]', s).forEach(x => { if (x.value.trim()) row.kop[x.dataset.kop] = x.value.trim(); });
      if (!row.nama) { UI.toast('Nama proyek wajib diisi', 'bad'); return; }
      try {
        const r = await API.call('projectSave', { row });
        s.remove();
        if (baru) { UI.toast('Proyek dibuat', 'ok'); location.hash = '#/p/' + r.id; }
        else { UI.toast('Tersimpan', 'ok'); await Master.load(true); App.route(); }
      } catch (e) {
        if (/[Kk]uota|Hubungi/.test(e.message)) { UI.sheet(`<p style="margin-top:0">${esc(e.message)}</p><a class="btn wa block" target="_blank" rel="noopener" href="${esc(waAdmin('Saya ingin menambah kuota proyek. Pesan aplikasi: "' + e.message + '"'))}">${I('wa')} Hubungi admin via WhatsApp</a>`, { title: 'Kuota proyek' }); return; }
        UI.toast(e.message, 'bad');
      }
    };
    const dl = $('#pj-del', s); if (dl) dl.onclick = async () => {
      if (!(await UI.confirm('Hapus proyek "' + p.nama + '" beserta form, tugas dan anggotanya? Tindakan ini tidak bisa dibatalkan.', 'Hapus', true))) return;
      try { await API.call('projectRemove', { id: p.id }); }
      catch (e) {
        if (!/respons/.test(e.message)) { UI.toast(e.message, 'bad'); return; }
        if (!(await UI.confirm(e.message.replace('centang hapus permanen', 'hapus permanen') + ' Hapus permanen sekarang?', 'Hapus permanen', true))) return;
        await API.call('projectRemove', { id: p.id, paksa: true });
      }
      s.remove(); Session.setProj(''); UI.toast('Proyek dihapus'); location.hash = '#/';
    };
  },

  /* =============== BERANDA PROYEK: panduan 5 langkah =============== */
  lihatLangkah: null,
  ceklist(M) {
    const p = M.project, aktif = M.forms.filter(f => f.status === 'aktif');
    const n = p.respons || 0, tg = p.target || 0, L = langkahOf(p);
    return [
      [ // 1 Siapkan
        { ok: M.faskes.length > 0, teks: 'Tambahkan Puskesmas / Rumah Sakit', href: '#/faskes', tip: 'Tulis nama tempat layanan yang akan disurvei.', perm: 'kelola' },
        { ok: M.units.length > 0, teks: 'Tambahkan unit layanan (Poli, Farmasi, …)', href: '#/faskes', tip: 'Buka tempat layanan, lalu ketuk “Isi unit standar”.', perm: 'kelola' },
        { ok: M.forms.length > 0, teks: 'Buat kuesioner', href: '#/forms/new?tpl=standar', tip: 'Paling mudah pakai Instrumen Standar (9 pertanyaan resmi).', perm: 'kelola' },
        { ok: aktif.length > 0, teks: 'Nyalakan kuesioner (status Aktif)', href: '#/forms', tip: 'Buka kuesioner → Pengaturan → pilih Aktif → Simpan.', perm: 'kelola' },
        { ok: M.periods.length > 0, teks: 'Buat periode survei', href: '#/periode', tip: 'Misalnya “Semester I 2027”.', opsional: true, perm: 'kelola' },
        { ok: M.members.length > 1, teks: 'Ajak tim', href: '#/anggota', tip: 'Undang petugas yang akan membantu.', opsional: true, perm: 'kelola' }
      ],
      [ // 2 Kumpulkan
        { ok: n > 0, teks: 'Sebarkan QR code / tautan survei', href: '#/bagikan', tip: 'Tempel QR di ruang tunggu atau kirim lewat WhatsApp.', perm: 'kelola' },
        { ok: n > 0, teks: 'Jawaban pertama masuk', href: '#/isi', tip: 'Petugas juga bisa mewawancarai pasien lewat Isi Survei.', perm: 'isi' },
        tg ? { ok: n >= tg, teks: `Capai target ${fmt.n(tg)} jawaban (sekarang ${fmt.n(n)})`, href: '#/isi', tip: 'Target dihitung dari jumlah pasien (rumus Krejcie & Morgan).', perm: 'isi' }
          : { ok: L > 1, teks: 'Tentukan target jawaban', href: '#/forms', tip: 'Isi “Populasi” di Pengaturan kuesioner agar target dihitung otomatis.', opsional: true, perm: 'kelola' }
      ],
      [ // 3 Periksa
        { ok: L > 2, teks: 'Periksa data: tandai Valid / Ditolak', href: '#/data', tip: 'Buang jawaban ganda atau yang tidak masuk akal.', perm: 'data' },
        { ok: L > 2, teks: 'Lihat dashboard hasil', href: '#/dashboard', tip: 'Lihat nilai IKM dan unsur yang masih rendah.', perm: 'agregat' }
      ],
      [ // 4 Laporkan
        { ok: L > 3, teks: 'Buat & unduh laporan', href: '#/laporan', tip: 'Pilih “Lengkap”, lalu unduh PDF/Word.', perm: 'agregat' },
        { ok: L > 3 || p.dashboard_publik, teks: 'Umumkan hasil (dashboard publik)', href: '#/embed', tip: 'Tampilkan hasil di website instansi.', opsional: true, perm: 'kelola' }
      ],
      []
    ];
  },
  async proyek(parts, q, segar) {
    if (parts[1] && parts[1] !== Session.proj) { Session.setProj(parts[1]); WS.lihatLangkah = null; }
    const pid = Session.proj;
    let M;
    if (!segar && !(Master.loaded && Master.pid === pid) && await Master.dariCache()) {
      M = Master.data; // tampil seketika dari data tersimpan, lalu diperbarui di latar
      Master.load(true).then(() => { if (location.hash.indexOf('#/p/' + pid) === 0 && !$('.tour') && !$('.overlay')) WS.proyek([], null, true); }).catch(() => { });
    } else M = segar ? Master.data : await Master.load(!Master.t || Date.now() - Master.t > 30000);
    const p = M.project, pk = M.paket || {}, peran = M.myRole;
    try { localStorage.setItem('skm_proj_last', p.id); } catch (e) { }
    const L = langkahOf(p);
    const lihat = WS.lihatLangkah === null || !Core.TAHAP[WS.lihatLangkah] ? L : WS.lihatLangkah;
    const CLS = WS.ceklist(M);
    const T = Core.TAHAP[lihat], CL = (CLS[lihat] || []).filter(c => Session.bisa(c.perm) || c.ok);
    const sisa = CL.filter(c => !c.ok && !c.opsional && Session.bisa(c.perm));
    const berikut = sisa[0] || CL.find(c => !c.ok && Session.bisa(c.perm));
    const peranTeks = { pemilik: 'Koordinator', datamanager: 'Data Manager', enumerator: 'Enumerator', pengamat: 'Pengamat' }[peran];
    const kerja = Session.bisa('tugas');
    // tombol "langkah ini beres" untuk langkah yang tidak bisa dideteksi otomatis
    const majuTeks = { 1: 'Jawaban sudah cukup — lanjut periksa data', 2: 'Data sudah diperiksa — lanjut buat laporan', 3: 'Laporan sudah dibuat — tandai selesai' }[lihat];
    const bisaMaju = kerja && lihat === L && majuTeks && !(lihat === 1 && p.target && p.respons >= p.target);
    const tiles = TILES.filter(x => Session.bisa(x.perm) && (!x.paket || pk[x.paket]));
    const GRUP = [['Siapkan', ['faskes', 'periode', 'std', 'forms']], ['Kumpulkan jawaban', ['isi', 'share', 'kiosk', 'antrean']], ['Periksa & laporkan', ['data', 'dash', 'lap', 'impor', 'embed']], ['Tim & bantuan', ['tugas', 'anggota', 'help']]];
    const tileHtml = x => `<a class="tile" href="${x.href}"><div class="t-ico ${x.c}">${I(x.ico)}</div><div class="t-lbl">${x.label}</div>${x.badge ? '<span class="badge hidden" data-qbadge></span>' : ''}${x.id === 'tugas' && p.tugas_saya ? `<span class="badge">${p.tugas_saya}</span>` : ''}</a>`;
    const sederhana = peran === 'enumerator' || peran === 'pengamat';
    const pct = p.target ? Math.min(100, Math.round(p.respons / p.target * 100)) : 0;

    App.view(`<div class="hero pj-hero" style="--pc:${esc(p.warna)}"><div class="wrap"><div class="hero-top"><a class="ibtn" style="color:#fff" href="#/" aria-label="Kembali">${I('back')}</a><div class="grow"><div class="hello">Kamu sebagai ${esc(peranTeks)}</div><div class="name">${esc(p.nama)}</div></div>
      ${Session.bisa('kelola') ? `<button class="ibtn" style="color:#fff" id="pj-set" title="Pengaturan proyek">${I('gear')}</button>` : ''}</div></div></div>
      <div class="wrap">
      ${sederhana ? `<div class="step-now card" style="--tc:${Core.TAHAP[peran === 'enumerator' ? 1 : 2].warna}"><div class="sn-head"><span class="sn-ico">${I(peran === 'enumerator' ? 'clip' : 'pie')}</span><div class="grow"><div class="sn-kecil">Tugas utamamu</div><h2>${peran === 'enumerator' ? 'Isi survei bersama pasien' : 'Lihat hasil survei'}</h2></div></div>
          <p>${peran === 'enumerator' ? 'Pilih kuesioner, lalu tanyakan setiap pertanyaan kepada pasien. Tetap bisa dipakai tanpa internet.' : 'Lihat nilai kepuasan pasien dan unduh laporannya.'}</p>
          ${p.target ? `<div class="target-bar"><div class="row small"><b class="grow">${fmt.n(p.respons)} dari ${fmt.n(p.target)} jawaban</b><span>${pct}%</span></div><div class="pbar big"><i style="width:${pct}%"></i></div></div>` : ''}
          <a class="btn lg block" href="${peran === 'enumerator' ? '#/isi' : '#/dashboard'}">${I(peran === 'enumerator' ? 'plus' : 'pie')} ${peran === 'enumerator' ? 'Mulai isi survei' : 'Buka dashboard'}</a>
          ${peran === 'pengamat' ? `<a class="btn line block mt" href="#/laporan">${I('doc')} Buka laporan</a>` : `<a class="btn line block mt" href="#/tugas">${I('task')} Lihat tugasku${p.tugas_saya ? ` (${p.tugas_saya})` : ''}</a>`}</div>` : `
        <div class="stepper">${Core.TAHAP.map((x, i) => `<button class="st ${i < L || L === 4 ? 'done' : i === L ? 'now' : ''} ${i === lihat ? 'sel' : ''}" data-st="${i}" style="--tc:${x.warna}"><span class="st-c">${i < L || L === 4 ? I('check') : i + 1}</span><span class="st-l">${esc(x.nama)}</span></button>`).join('')}</div>
        <div class="step-now card" style="--tc:${T.warna}">
          <div class="sn-head"><span class="sn-ico">${I(T.ico)}</span><div class="grow"><div class="sn-kecil">${lihat === L ? (L === 4 ? 'Semua langkah beres' : 'Langkah yang sedang dikerjakan') : lihat < L ? 'Langkah yang sudah lewat' : 'Langkah berikutnya'}</div><h2>Langkah ${lihat + 1}: ${esc(T.panjang)}</h2></div></div>
          ${lihat === 1 && p.target ? `<div class="target-bar"><div class="row small"><b class="grow">${fmt.n(p.respons)} dari ${fmt.n(p.target)} jawaban</b><span>${pct}%</span></div><div class="pbar big"><i style="width:${pct}%"></i></div></div>` : ''}
          ${lihat === 4 ? `<p>Hebat! Survei ini sudah selesai. Gunakan hasilnya untuk memperbaiki layanan.</p><a class="btn lg block" href="#/laporan">${I('doc')} Buka laporan</a>` :
            berikut ? `<p class="sn-next">Berikutnya: <b>${esc(berikut.teks)}</b><br><span class="muted small">${esc(berikut.tip)}</span></p><a class="btn lg block" href="${berikut.href}">${I('rocket')} Kerjakan sekarang</a>` :
            `<p class="sn-next">${I('check')} Semua pekerjaan di langkah ini sudah beres.</p>`}
          ${bisaMaju ? `<button class="btn line block mt" id="pj-maju">${I('check')} ${majuTeks}</button>` : ''}
          <button class="btn ghost block mt" data-steptour="${lihat}">${I('help')} Lihat cara mengerjakan langkah ini</button>
        </div>
        ${CL.length ? `<div class="sec-title"><h3>Daftar periksa langkah ${lihat + 1}</h3><span class="small muted">${CL.filter(c => c.ok).length}/${CL.length} beres</span></div>
        <div class="list ceklist">${CL.map(c => `<a class="li ${c.ok ? 'ok' : ''}" href="${Session.bisa(c.perm) ? c.href : '#/p/' + p.id}"><span class="ck">${c.ok ? I('check') : ''}</span><div class="grow"><div class="li-t">${esc(c.teks)}${c.opsional ? ' <span class="chip gray">boleh dilewati</span>' : ''}</div><div class="li-s">${esc(c.tip)}</div></div>${I('chev', 'chev')}</a>`).join('')}</div>` : ''}`}
      <div class="sec-title"><h3>Semua menu</h3>${p.isi_publik ? '<span class="chip ok">' + I('globe') + ' Publik</span>' : '<span class="chip gray">' + I('lock') + ' Hanya anggota</span>'}</div>
      <div class="menu-grup">${GRUP.map(g => { const ts = g[1].map(id => tiles.find(t => t.id === id)).filter(Boolean); return ts.length ? `<div class="mg"><div class="mg-h">${esc(g[0])}</div><div class="tiles">${ts.map(tileHtml).join('')}</div></div>` : ''; }).join('')}</div>
      <div class="sec-title"><h3>Tugas tim yang berjalan</h3><a class="small" href="#/tugas">Lihat semua</a></div><div id="pj-tasks"></div>
      ${pk.respons || pk.kedaluwarsa ? `<div class="card small mt">${pk.kedaluwarsa ? '<b style="color:var(--bad)">Masa berlaku paket sudah habis.</b> Survei belum bisa menerima jawaban baru.' : `Paket <b>${esc(pk.nama)}</b>: maksimal ${fmt.n(pk.respons)} jawaban per kuesioner.`} <a href="#/paket">Lihat paket</a></div>` : ''}
      <div style="height:14px"></div></div>`);
    const st = $('#pj-set'); if (st) st.onclick = () => WS.editProyek(p);
    $$('[data-st]').forEach(b => b.onclick = () => { WS.lihatLangkah = +b.dataset.st === L ? null : +b.dataset.st; WS.proyek([]); });
    $$('[data-steptour]').forEach(b => b.onclick = () => Tour.langkah(+b.dataset.steptour));
    const mj = $('#pj-maju'); if (mj) mj.onclick = async () => {
      if (!(await UI.confirm('Tandai langkah ' + (lihat + 1) + ' sudah beres dan lanjut ke langkah ' + (lihat + 2) + '?', 'Ya, lanjut'))) return;
      await API.call('projectSave', { row: { id: p.id, tahap: Core.TAHAP[Math.min(lihat + 1, 4)].id } });
      WS.lihatLangkah = null; UI.toast('Mantap! Lanjut ke langkah ' + (lihat + 2), 'ok'); WS.proyek([]);
    };
    const mine = (M.tasks || []).filter(x => x.status !== 'selesai').sort((a, b) => (a.tenggat || '9') < (b.tenggat || '9') ? -1 : 1).slice(0, 3);
    $('#pj-tasks').innerHTML = mine.length ? `<div class="list">${mine.map(WS.baris).join('')}</div>` : `<div class="card small muted">Tidak ada tugas berjalan.</div>`;
    $$('#pj-tasks [data-task]').forEach(li => li.onclick = () => WS.editTugas(M.tasks.find(x => x.id === li.dataset.task), () => WS.proyek([])));
    Sync.badge();
    // tur rinci langkah otomatis saat pertama kali sampai di langkah ini
    const lanjutTur = () => { if (!sederhana && L < 4 && !Tour.seen('langkah' + L) && !localStorage.getItem('skm_tour_mati') && location.hash.indexOf('#/p/') === 0) Tour.langkah(L); };
    Tour.setelah.p = lanjutTur; // tur halaman proyek → langsung disambung tur langkah
    if (Tour.seen('p')) setTimeout(lanjutTur, 900);
  },

  /* =============== TUGAS TIM (Kanban) =============== */
  tugasFilter: 'semua',
  baris(t) {
    const tl = t.tenggat && t.status !== 'selesai' && t.tenggat < fmt.today();
    const m = (Master.data.members || []).find(x => x.email === t.pic);
    return `<div class="li" data-task="${t.id}"><div class="avatar sm">${inisial(m ? m.nama : t.pic)}</div><div class="grow"><div class="li-t">${esc(t.judul)}</div><div class="li-s">${esc(m ? m.nama : t.pic || 'Belum ada PIC')}${t.tenggat ? ' · <span style="' + (tl ? 'color:var(--bad);font-weight:700' : '') + '">' + fmt.date(t.tenggat) + '</span>' : ''}${t.target ? ' · ' + (t.capaian || 0) + '/' + t.target : ''}</div></div><span class="chip ${t.status === 'selesai' ? 'ok' : t.status === 'proses' ? 'info' : 'gray'}">${esc((Core.STATUS_TUGAS.find(s => s.id === t.status) || {}).nama || t.status)}</span></div>`;
  },
  async tugas() {
    const M = await Master.load(true);
    const me = Session.user.email, f = this.tugasFilter;
    let list = M.tasks.slice();
    if (f === 'saya') list = list.filter(t => t.pic === me);
    const kartu = t => {
      const tl = t.tenggat && t.status !== 'selesai' && t.tenggat < fmt.today();
      const m = M.members.find(x => x.email === t.pic);
      const pr = t.target ? Math.min(100, Math.round((+t.capaian || 0) / t.target * 100)) : null;
      const bisa = Session.bisa('tugas') || t.pic === me;
      return `<div class="tk-card prio-${t.prioritas || 'sedang'}" data-id="${t.id}" ${bisa ? 'draggable="true"' : ''} data-bisa="${bisa ? 1 : ''}"><div class="tk-t">${esc(t.judul)}</div>${t.deskripsi ? `<div class="tk-d">${esc(t.deskripsi)}</div>` : ''}
        ${pr !== null ? `<div class="pbar"><i style="width:${pr}%"></i></div><div class="small muted">${t.capaian || 0} / ${t.target}</div>` : ''}
        <div class="tk-f"><div class="avatar xs" title="${esc(m ? m.nama : t.pic)}">${inisial(m ? m.nama : t.pic)}</div><span class="grow small ${tl ? 'late' : 'muted'}">${t.tenggat ? (tl ? 'Terlambat · ' : '') + fmt.date(t.tenggat) : ''}</span>${t.prioritas === 'tinggi' ? '<span class="chip bad">Tinggi</span>' : ''}</div></div>`;
    };
    App.view(UI.topbar('Tugas Tim', { right: Session.bisa('tugas') ? `<button class="ibtn" id="tk-add" title="Tambah tugas">${I('plus')}</button>` : '' }) + `<div class="wrap mt">
      <div class="row"><div class="seg grow" id="tk-f"><button data-f="semua" class="${f === 'semua' ? 'on' : ''}">Semua (${M.tasks.length})</button><button data-f="saya" class="${f === 'saya' ? 'on' : ''}">Tugas saya (${M.tasks.filter(t => t.pic === me).length})</button></div></div>
      <div class="kanban mt">${Core.STATUS_TUGAS.map(s => { const ts = list.filter(t => (t.status || 'belum') === s.id); return `<div class="kb-col" data-col="${s.id}"><div class="kb-h">${esc(s.nama)}<span class="kb-n">${ts.length}</span></div><div class="kb-list">${ts.map(kartu).join('') || '<div class="kb-empty">—</div>'}</div>${s.id === 'belum' && Session.bisa('tugas') ? `<button class="kb-add" data-add>${I('plus')} Tambah tugas</button>` : ''}</div>`; }).join('')}</div>
      <p class="help center">Ketuk kartu untuk mengubah status/capaian. Di desktop, seret kartu antar kolom.</p></div>`);
    $$('#tk-f button').forEach(b => b.onclick = () => { this.tugasFilter = b.dataset.f; WS.tugas(); });
    const add = () => WS.editTugas(null, () => WS.tugas());
    const a = $('#tk-add'); if (a) a.onclick = add;
    $$('[data-add]').forEach(b => b.onclick = add);
    $$('.tk-card').forEach(c => c.onclick = () => WS.editTugas(M.tasks.find(t => t.id === c.dataset.id), () => WS.tugas()));
    WS.dnd($('#app'), '.tk-card', '.kb-col', async (id, col) => { try { await API.call('save', { table: 'tasks', row: { id, status: col } }); } catch (e) { UI.toast(e.message, 'bad'); } WS.tugas(); }, el => !!el.dataset.bisa);
  },
  editTugas(t, done) {
    const M = Master.data, baru = !t, full = Session.bisa('tugas');
    t = t || { status: 'belum', prioritas: 'sedang', pic: '' };
    if (!full && t.pic !== Session.user.email) { UI.sheet(`<div class="small">${WS.baris(t)}</div>${t.deskripsi ? `<p>${esc(t.deskripsi)}</p>` : ''}`, { title: 'Detail tugas' }); return; }
    const ro = full ? '' : 'disabled';
    const s = UI.sheet(`<div class="field"><label>Judul tugas</label><input class="inp" id="tk-j" value="${esc(t.judul || '')}" ${ro}></div>
      <div class="field"><label>Deskripsi</label><textarea class="inp" id="tk-d" rows="2" ${ro}>${esc(t.deskripsi || '')}</textarea></div>
      <div class="row" style="gap:8px"><div class="field grow"><label>PIC</label><select class="inp" id="tk-p" ${ro}>${UI.opts(M.members, t.pic, 'email', 'nama', '— pilih —')}</select></div><div class="field grow"><label>Tenggat</label><input class="inp" type="date" id="tk-tg" value="${esc(String(t.tenggat || '').slice(0, 10))}" ${ro}></div></div>
      <div class="row" style="gap:8px"><div class="field grow"><label>Status</label><select class="inp" id="tk-s">${UI.opts(Core.STATUS_TUGAS, t.status)}</select></div><div class="field grow"><label>Prioritas</label><select class="inp" id="tk-pr" ${ro}>${UI.opts([{ id: 'rendah', nama: 'Rendah' }, { id: 'sedang', nama: 'Sedang' }, { id: 'tinggi', nama: 'Tinggi' }], t.prioritas)}</select></div></div>
      <div class="row" style="gap:8px"><div class="field grow"><label>Target (angka, opsional)</label><input class="inp" type="number" id="tk-tr" value="${esc(t.target || '')}" placeholder="mis. 60 responden" ${ro}></div><div class="field grow"><label>Capaian</label><input class="inp" type="number" id="tk-c" value="${esc(t.capaian || '')}"></div></div>
      <div class="row mt">${!baru && full ? `<button class="btn danger" id="tk-del">${I('trash')}</button>` : ''}<button class="btn grow" id="tk-ok">Simpan</button></div>`, { title: baru ? 'Tugas baru' : 'Edit tugas' });
    $('#tk-ok', s).onclick = async () => {
      const row = { id: t.id, status: $('#tk-s', s).value, capaian: $('#tk-c', s).value };
      if (full) Object.assign(row, { judul: $('#tk-j', s).value.trim(), deskripsi: $('#tk-d', s).value, pic: $('#tk-p', s).value, tenggat: $('#tk-tg', s).value, prioritas: $('#tk-pr', s).value, target: $('#tk-tr', s).value });
      if (full && !row.judul) { UI.toast('Judul wajib diisi', 'bad'); return; }
      if (row.target && row.capaian !== '' && +row.capaian >= +row.target && row.status !== 'selesai' && await UI.confirm('Capaian sudah memenuhi target. Tandai tugas selesai?', 'Tandai selesai')) row.status = 'selesai';
      try { await API.call('save', { table: 'tasks', row }); s.remove(); UI.toast('Tugas tersimpan', 'ok'); done && done(); } catch (e) { UI.toast(e.message, 'bad'); }
    };
    const d = $('#tk-del', s); if (d) d.onclick = async () => { if (await UI.confirm('Hapus tugas ini?', 'Hapus', true)) { await API.call('remove', { table: 'tasks', id: t.id }); s.remove(); done && done(); } };
  },

  /* =============== ANGGOTA & UNDANGAN =============== */
  async anggota() {
    const M = await Master.load(true);
    const kelola = Session.bisa('kelola');
    const link = inv => App.base + '#/undangan/' + inv.token;
    App.view(UI.topbar('Anggota Proyek', { right: kelola ? `<button class="ibtn" id="ag-add" title="Tambah anggota">${I('plus')}</button>` : '' }) + `<div class="wrap narrow mt">
      <div class="card small" style="background:var(--pri-soft);box-shadow:none"><b>${esc(M.project.nama)}</b> — ${M.project.isi_publik ? 'survei aktif dapat diisi publik lewat link/QR,' : 'survei hanya diisi petugas proyek,'} sedangkan data, dashboard internal & laporan hanya untuk anggota di bawah ini.</div>
      <div class="list mt">${M.members.map(m => `<div class="li" data-m="${esc(m.email)}"><div class="avatar sm">${inisial(m.nama)}</div><div class="grow"><div class="li-t">${esc(m.nama)}${m.email === Session.user.email ? ' <span class="small muted">(Anda)</span>' : ''}</div><div class="li-s">${esc(m.email)}</div></div>${peranChip(m.peran)}</div>`).join('')}</div>
      ${kelola ? `<div class="sec-title"><h3>Tautan undangan aktif</h3><button class="btn sm ghost" id="ag-inv">${I('link')} Buat tautan</button></div>
        <div class="list">${M.invites.length ? M.invites.map(v => `<div class="li" style="cursor:default"><div class="li-ico c9">${I('link')}</div><div class="grow"><div class="li-t">${esc(Core.PROJ_ROLES[v.peran])}${v.email ? ' · ' + esc(v.email) : ' · siapa saja'}</div><div class="li-s">Berlaku s.d. ${fmt.date(v.kedaluwarsa)}${v.email ? '' : ' · bisa dipakai berulang'}</div></div><button class="ibtn" data-cp="${v.token}" title="Salin">${I('copy')}</button><button class="ibtn" data-rv="${v.token}" title="Cabut">${I('trash')}</button></div>`).join('') : `<div class="card small muted">Belum ada tautan undangan.</div>`}</div>` : ''}
      <div class="sec-title"><h3>Hak akses peran</h3></div><div class="card small"><table class="tbl"><tr><th>Peran</th><th>Akses</th></tr>
        <tr><td><b>Koordinator Proyek</b></td><td>Semua menu: form, fasilitas, periode, anggota, visibilitas, data, laporan</td></tr>
        <tr><td><b>Data Manager</b></td><td>Validasi & edit data, impor, dashboard, laporan, kelola tugas, mengisi survei</td></tr>
        <tr><td><b>Enumerator</b></td><td>Mengisi survei (offline), melihat & memperbarui tugasnya sendiri</td></tr>
        <tr><td><b>Pengamat</b></td><td>Dashboard & laporan agregat saja (mis. Kepala Dinas/Puskesmas)</td></tr></table></div></div>`);
    if (!kelola) return;
    const peranSel = (id, v) => `<select class="inp" id="${id}">${Object.keys(Core.PROJ_ROLES).filter(r => r !== 'pemilik').map(r => `<option value="${r}" ${v === r ? 'selected' : ''}>${Core.PROJ_ROLES[r]}</option>`).join('')}</select>`;
    const share = inv => {
      const url = link(inv), txt = `Anda diundang bergabung ke proyek "${M.project.nama}" sebagai ${Core.PROJ_ROLES[inv.peran]} di Survey Master. Buka: ${url}`;
      const s = UI.sheet(`<p class="small muted" style="margin-top:0">Kirim tautan ini. Penerima yang belum punya akun dapat mendaftar dan langsung bergabung tanpa menunggu persetujuan.</p><input class="inp" readonly value="${esc(url)}"><div class="row mt"><button class="btn line grow" id="sh-cp">${I('copy')} Salin</button><a class="btn grow" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(txt)}">${I('wa')} WhatsApp</a></div>`, { title: 'Tautan undangan' });
      $('#sh-cp', s).onclick = () => UI.copy(url);
    };
    $('#ag-inv').onclick = () => {
      const s = UI.sheet(`<div class="field"><label>Peran</label>${peranSel('iv-p', 'enumerator')}</div><div class="field"><label>Khusus email (opsional)</label><input class="inp" type="email" id="iv-e" placeholder="kosongkan = siapa saja yang menerima tautan"></div><div class="field"><label>Masa berlaku</label><select class="inp" id="iv-h"><option value="3">3 hari</option><option value="7">7 hari</option><option value="14" selected>14 hari</option><option value="30">30 hari</option></select></div><button class="btn block" id="iv-ok">${I('link')} Buat tautan</button>`, { title: 'Undang anggota' });
      $('#iv-ok', s).onclick = async () => { const inv = await API.call('inviteCreate', { peran: $('#iv-p', s).value, email: $('#iv-e', s).value.trim(), hari: $('#iv-h', s).value }); s.remove(); await Master.load(true); WS.anggota(); share(inv); };
    };
    $$('[data-cp]').forEach(b => b.onclick = () => share(M.invites.find(v => v.token === b.dataset.cp)));
    $$('[data-rv]').forEach(b => b.onclick = async () => { if (await UI.confirm('Cabut tautan undangan ini?', 'Cabut', true)) { await API.call('inviteRevoke', { token: b.dataset.rv }); WS.anggota(); } });
    $('#ag-add').onclick = () => {
      const s = UI.sheet(`<div class="field"><label>Email akun</label><input class="inp" type="email" id="ag-e" placeholder="nama@instansi.go.id"></div><div class="field"><label>Peran di proyek</label>${peranSel('ag-p', 'enumerator')}</div>
        ${M.faskes.length > 1 ? `<div class="field"><label>Batasi ke fasilitas (opsional)</label>${M.faskes.map(f => `<label class="opt multi" data-f="${f.id}"><span class="dot"></span><span>${esc(f.nama)}</span></label>`).join('')}</div>` : ''}
        <div class="err hidden" id="ag-err"></div><button class="btn block" id="ag-ok">Tambahkan</button><p class="help">Belum punya akun? Gunakan <b>Buat tautan</b> undangan.</p>`, { title: 'Tambah anggota' });
      const sel = new Set(); $$('[data-f]', s).forEach(o => o.onclick = e => { e.preventDefault(); sel.has(o.dataset.f) ? sel.delete(o.dataset.f) : sel.add(o.dataset.f); o.classList.toggle('on'); });
      $('#ag-ok', s).onclick = async () => {
        try { await API.call('memberSave', { email: $('#ag-e', s).value, peran: $('#ag-p', s).value, faskes_ids: sel.size ? Array.from(sel) : undefined }); s.remove(); UI.toast('Anggota ditambahkan', 'ok'); WS.anggota(); }
        catch (e) {
          if (!/belum terdaftar/.test(e.message)) { const er = $('#ag-err', s); er.textContent = e.message; er.classList.remove('hidden'); return; }
          const em = $('#ag-e', s).value.trim(), pr = $('#ag-p', s).value; s.remove();
          if (await UI.confirm(e.message.split('.')[0] + '. Buat tautan undangan khusus untuk ' + em + '?', 'Buat undangan')) { const inv = await API.call('inviteCreate', { peran: pr, email: em, hari: 14 }); await Master.load(true); WS.anggota(); share(inv); }
        }
      };
    };
    $$('[data-m]').forEach(li => li.onclick = () => {
      const m = M.members.find(x => x.email === li.dataset.m);
      if (m.pemilik) return;
      const s = UI.sheet(`<div class="li" style="cursor:default;padding:0"><div class="avatar sm">${inisial(m.nama)}</div><div class="grow"><b>${esc(m.nama)}</b><div class="small muted">${esc(m.email)}</div></div></div><div class="field mt"><label>Peran</label>${peranSel('mb-p', m.peran)}</div>
        <div class="row"><button class="btn danger" id="mb-del">${I('trash')} Keluarkan</button><button class="btn grow" id="mb-ok">Simpan</button></div>`, { title: 'Anggota' });
      $('#mb-ok', s).onclick = async () => { await API.call('memberSave', { email: m.email, peran: $('#mb-p', s).value }); s.remove(); WS.anggota(); };
      $('#mb-del', s).onclick = async () => { if (await UI.confirm('Keluarkan ' + m.nama + ' dari proyek?', 'Keluarkan', true)) { await API.call('memberRemove', { id: m.id }); s.remove(); WS.anggota(); } };
    });
  }
};
