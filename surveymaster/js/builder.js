/* builder.js — generator/pembuat form (mirip Google Form / Kobo / Clappia) */
const Builder = (() => {
  const T = Core.TYPES;
  const OPS = Object.keys(Core.OPS).map(k => [k, Core.OPS[k]]);
  const OP_PILIHAN = ['=', '!=', 'salah_satu', 'bukan_salah_satu', 'terisi', 'kosong'];
  const OP_MULTI = ['memuat', 'tidak_memuat', 'salah_satu', 'bukan_salah_satu', 'jumlah_pilih', 'terisi', 'kosong'];
  const OP_ANGKA = ['=', '!=', '>', '<', '>=', '<=', 'antara', 'terisi', 'kosong'];
  const OP_TEKS = ['=', '!=', 'salah_satu', 'terisi', 'kosong'];
  const HARI = ['Senin', 'Selasa', 'Rabu', 'Kamis', "Jum'at", 'Sabtu', 'Minggu'].map((l, i) => ({ v: String(i + 1), l }));
  const FUNGSI_BANTU = [['jika(syarat, a, b)', 'nilai a bila syarat benar, selain itu b'], ['bulat(x, d)', 'pembulatan'], ['min(a,b,…) / max(…)', 'nilai terkecil/terbesar'], ['jumlah(a,b,…) / rata(…)', 'jumlah / rata-rata (kosong diabaikan)'], ['abs(x) / akar(x)', 'nilai mutlak / akar kuadrat'], ['hari_antara(t1, t2)', 'selisih hari dua tanggal'], ['minggu_antara(t1, t2)', 'selisih minggu (dibulatkan ke bawah)'], ['tahun_antara(t1, t2)', 'selisih tahun (umur)'], ['tambah_hari(t, n)', 'tanggal + n hari'], ['hari_ini()', 'tanggal hari ini']];

  function newQ(tipe, form) {
    let n = (form.pertanyaan || []).length + 1;
    let id = 'q' + n;
    while (form.pertanyaan.some(q => q.id === id)) id = 'q' + (++n);
    const q = { id, tipe, label: tipe === 'halaman' ? 'Bagian baru' : tipe === 'catatan' ? 'Teks keterangan' : 'Pertanyaan baru', wajib: !Core.NON_INPUT[tipe] };
    if (T[tipe].opsi) q.opsi = tipe === 'skala_ikm' ? Core.opsiList(['Tidak baik', 'Kurang baik', 'Baik', 'Sangat baik']) : Core.opsiList(['Opsi 1', 'Opsi 2']);
    if (tipe === 'skala_ikm') { q.ikm = true; q.kategori = 'unsur'; const k = form.pertanyaan.filter(x => x.ikm).length + 1; q.unsur = 'U' + k; q.unsur_nama = 'Unsur ' + k; }
    if (tipe === 'matriks') { q.baris = Core.opsiList(['Baris 1', 'Baris 2']); q.opsi = Core.opsiList(['Kurang', 'Cukup', 'Baik']); }
    if (tipe === 'rating') q.max = 5;
    if (tipe === 'skala_linear') { q.min = 0; q.max = 10; q.lbl_min = 'Sangat tidak mungkin'; q.lbl_max = 'Sangat mungkin'; }
    if (tipe === 'hitung') { q.label = 'Hasil perhitungan'; q.rumus = ''; q.desimal = 2; q.tampil_nilai = true; q.wajib = false; }
    return q;
  }

  function mount(el, form, opts) {
    form = JSON.parse(JSON.stringify(form));
    form.pertanyaan = form.pertanyaan || [];
    let tab = 'q', open = -1, dirty = false, lastCheck = Core.periksaLogika(form);
    const M = Master.data;
    const PK = M.paket || {}, PJ = M.project;

    const lgOpen = {};
    function render() {
      lastCheck = Core.periksaLogika(form);
      el.innerHTML = UI.topbar(form.id ? 'Ubah Kuesioner' : 'Kuesioner Baru', { right: `<button class="btn sm" style="background:#fff;color:var(--pri)" id="b-save">${I('check')} Simpan</button>` }) +
        `<div class="wrap narrow mt"><div class="seg" id="b-tabs">
          <button data-t="q" class="${tab === 'q' ? 'on' : ''}">Pertanyaan (${form.pertanyaan.filter(q => !Core.NON_INPUT[q.tipe]).length})</button>
          <button data-t="s" class="${tab === 's' ? 'on' : ''}">Pengaturan</button>
          <button data-t="p" class="${tab === 'p' ? 'on' : ''}">Pratinjau</button></div>
          <div id="b-body" class="mt"></div></div>`;
      $$('#b-tabs button', el).forEach(b => b.onclick = () => { tab = b.dataset.t; render(); });
      $('#b-save', el).onclick = save;
      const body = $('#b-body', el);
      if (tab === 'q') renderQuestions(body);
      else if (tab === 's') renderSettings(body);
      else renderPreview(body);
    }

    async function save() {
      if (!form.judul) { UI.toast('Judul form wajib diisi', 'bad'); tab = 's'; render(); return; }
      const ids = form.pertanyaan.map(q => q.id);
      const dup = ids.find((x, i) => ids.indexOf(x) !== i);
      if (dup) { UI.toast('ID pertanyaan ganda: ' + dup, 'bad'); return; }
      const gal = Core.periksaLogika(form).filter(x => x.jenis === 'galat');
      if (gal.length && form.status === 'aktif' && !(await UI.confirm(gal.length + ' galat logika ditemukan (lihat Pemeriksa logika). Tetap simpan form aktif ini?', 'Tetap simpan'))) return;
      const btn = $('#b-save', el); btn.disabled = true;
      try {
        const saved = await API.call('save', { table: 'forms', row: { id: form.id, schema: form } });
        form.id = saved.id; dirty = false;
        UI.toast('Form tersimpan', 'ok');
        if (opts && opts.onSave) opts.onSave(saved);
      } catch (e) { UI.toast(e.message, 'bad'); }
      btn.disabled = false;
    }

    /* ---------- Tab Pertanyaan ---------- */
    function renderQuestions(body) {
      body.innerHTML = `
        <div class="row wrap" style="margin-bottom:12px">
          <button class="btn sm ghost" id="b-tpl">${I('star')} Sisipkan 9 unsur SKM</button>
          <button class="btn sm line" id="b-exp">${I('dl')} Ekspor JSON</button>
          <label class="btn sm line">${I('up')} Impor JSON<input type="file" accept=".json" id="b-imp" hidden></label>
        </div>
        ${checkerHtml()}
        <div id="b-list">${form.pertanyaan.length ? form.pertanyaan.map((q, i) => qCard(q, i)).join('') : UI.empty('Belum ada pertanyaan. Tekan tombol + untuk menambah.', 'build')}</div>
        <button class="btn lg block mt" id="b-add">${I('plus')} Tambah pertanyaan</button>`;
      $('#b-add', body).onclick = () => palette(form.pertanyaan.length);
      $('#b-tpl', body).onclick = () => {
        const t = Core.templateStandar().pertanyaan.filter(q => q.ikm || q.id === 'h_unsur');
        const exist = new Set(form.pertanyaan.map(q => q.id));
        t.forEach(q => { if (!exist.has(q.id)) form.pertanyaan.push(q); });
        dirty = true; UI.toast('9 unsur SKM ditambahkan', 'ok'); render();
      };
      $('#b-exp', body).onclick = () => UI.download((form.judul || 'form').replace(/\W+/g, '_') + '.json', new Blob([JSON.stringify(form, null, 2)], { type: 'application/json' }));
      $('#b-imp', body).onchange = async e => {
        try {
          const j = JSON.parse(await e.target.files[0].text());
          if (!Array.isArray(j.pertanyaan)) throw new Error('Format tidak dikenali');
          const id = form.id; Object.assign(form, j); form.id = id; dirty = true; UI.toast('Form diimpor', 'ok'); render();
        } catch (er) { UI.toast('Gagal impor: ' + er.message, 'bad'); }
      };
      $$('.qcard', body).forEach(c => bindCard(c, parseInt(c.dataset.i, 10)));
      $$('[data-goq]', body).forEach(x => x.onclick = () => { open = form.pertanyaan.findIndex(q => q.id === x.dataset.goq); lgOpen[x.dataset.goq] = 1; render(); setTimeout(() => { const cd = $(`.qcard[data-i="${open}"]`, el); if (cd) cd.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50); });
    }
    function checkerHtml() {
      const g = lastCheck.filter(x => x.jenis === 'galat'), w = lastCheck.filter(x => x.jenis !== 'galat');
      const nLogic = form.pertanyaan.filter(q => Core.normLogika(q.logika) || Core.normLogika(q.akhiri) || q.tipe === 'hitung' || q.lanjut || (q.opsi || []).some(o => o.lompat || o.tampil)).length;
      if (!lastCheck.length) return nLogic ? `<div class="lg-check ok">${I('check')} Pemeriksa logika: tidak ada masalah pada ${nLogic} pertanyaan berlogika.</div>` : '';
      return `<details class="lg-check ${g.length ? 'bad' : 'warn'}" open><summary>${I('help')} Pemeriksa logika: ${g.length} galat, ${w.length} peringatan</summary>
        <div class="list mt">${lastCheck.map(x => `<div class="li" data-goq="${esc(x.q)}"><span class="chip ${x.jenis === 'galat' ? 'bad' : 'warn'}">${x.jenis}</span><div class="grow small"><code>${esc(x.q)}</code> · ${esc(x.pesan)}</div>${I('chev', 'chev')}</div>`).join('')}</div></details>`;
    }

    function badges(q) {
      const b = [];
      if (Core.normLogika(q.logika)) b.push(['eye', q.tipe === 'halaman' ? 'bagian bersyarat' : 'tampil bersyarat']);
      if ((q.opsi || []).some(o => o.lompat) || q.lompat_ya || q.lompat_tidak || q.lanjut) b.push(['branch', 'lompat']);
      if ((q.opsi || []).some(o => o.tampil)) b.push(['filter', 'filter opsi']);
      if (Core.normLogika(q.akhiri)) b.push(['x', 'akhiri survei']);
      if (Core.normLogika(q.validasi)) b.push(['shield', 'validasi']);
      if (q.tipe === 'hitung') b.push(['fx', q.rumus || 'rumus kosong']);
      if (/\{[A-Za-z0-9_]+\}/.test((q.label || '') + (q.hint || ''))) b.push(['link', 'piping']);
      const er = (lastCheck || []).filter(x => x.q === q.id);
      if (er.length) b.push(['help', er.length + ' masalah', er.some(x => x.jenis === 'galat') ? 'bad' : 'warn']);
      return b.length ? `<div class="lg-badges">${b.map(x => `<span class="chip ${x[2] || 'info'}">${I(x[0])}${esc(x[1])}</span>`).join('')}</div>` : '';
    }

    function qCard(q, i) {
      const isOpen = open === i;
      const t = T[q.tipe] || { ico: '?', label: q.tipe };
      return `<div class="qcard ${isOpen ? 'open' : ''} ${q.tipe === 'halaman' ? 'page' : ''}" data-i="${i}">
        <div class="qc-head" data-toggle><div class="qc-type">${t.ico}</div><div class="grow"><div class="qc-lbl">${esc(q.label)}</div>
          <div class="small muted">${esc(t.label)} · <code>${esc(q.id)}</code>${q.wajib ? ' · wajib' : ''}${q.ikm ? ' · ' + esc(q.unsur || 'IKM') : ''}${q.pii ? ' · data pribadi' : ''}</div>${badges(q)}</div>
          ${I(isOpen ? 'up' : 'down', 'chev')}</div>
        ${isOpen ? `<div class="qc-body">${editor(q, i)}</div>` : ''}
      </div>`;
    }

    function editor(q, i) {
      const t = T[q.tipe];
      let h = `<div class="field"><label>${q.tipe === 'halaman' ? 'Judul bagian' : 'Teks pertanyaan'}</label><textarea class="inp" rows="2" data-f="label">${esc(q.label)}</textarea></div>`;
      if (q.tipe === 'halaman') return h + sectionEditor(q, i) + tools(i);
      h += `<div class="help" style="margin:-6px 0 10px">Sisipkan jawaban sebelumnya dengan <code>{id}</code>, mis. <code>{nama}</code>, atau konteks <code>{_unit}</code>, <code>{_faskes}</code>.</div>`;
      h += `<div class="field"><label>Petunjuk (opsional)</label><input class="inp" data-f="hint" value="${esc(q.hint || '')}"></div>`;
      if (q.tipe === 'catatan') return h + condBlock(q, 'logika', i, 'Tampilkan teks ini jika', 'Selalu tampil') + tools(i);
      if (q.tipe === 'hitung') return h + `<div class="field"><label>ID variabel</label><input class="inp" data-f="id" value="${esc(q.id)}"></div>` + hitungEditor(q, i) + condBlock(q, 'logika', i, 'Hitung & tampilkan jika', 'Selalu dihitung') + tools(i);
      h += `<div class="field"><label>ID variabel</label><input class="inp" data-f="id" value="${esc(q.id)}"><div class="help">Nama kolom di spreadsheet. Huruf kecil, angka, garis bawah.</div></div>
        <div class="field"><label>Jenis pertanyaan</label><select class="inp" data-f="tipe">${Object.keys(T).filter(k => k !== 'halaman' && k !== 'catatan').map(k => `<option value="${k}" ${k === q.tipe ? 'selected' : ''}>${T[k].label}</option>`).join('')}</select></div>
        <label class="switch"><span>Wajib diisi</span><input type="checkbox" data-b="wajib" ${q.wajib ? 'checked' : ''}></label>
        <label class="switch"><span>Data pribadi (disembunyikan dari publik & disamarkan)</span><input type="checkbox" data-b="pii" ${q.pii ? 'checked' : ''}></label>
        <div class="field"><label>Kategori (untuk laporan)</label><select class="inp" data-f="kategori">${[['', 'Lainnya'], ['profil', 'Profil responden'], ['unsur', 'Unsur pelayanan'], ['lain', 'Saran / umum']].map(o => `<option value="${o[0]}" ${(q.kategori || '') === o[0] ? 'selected' : ''}>${o[1]}</option>`).join('')}</select></div>`;
      if (q.tipe === 'skala_ikm') {
        h += `<label class="switch"><span>Hitung sebagai unsur IKM</span><input type="checkbox" data-b="ikm" ${q.ikm ? 'checked' : ''}></label>
          <div class="row"><div class="field" style="width:90px"><label>Kode</label><input class="inp" data-f="unsur" value="${esc(q.unsur || '')}"></div>
          <div class="field grow"><label>Nama unsur</label><input class="inp" data-f="unsur_nama" value="${esc(q.unsur_nama || '')}"></div></div>
          <div class="help" style="margin:-6px 0 10px">Nilai opsi harus 1–4 (1 = terendah). Bobot tiap unsur = 1/jumlah unsur.</div>`;
      }
      if (q.tipe === 'angka' || q.tipe === 'desimal') {
        h += `<div class="row"><div class="field grow"><label>Minimal</label><input class="inp" type="number" data-n="min" value="${esc(q.min ?? '')}"></div><div class="field grow"><label>Maksimal</label><input class="inp" type="number" data-n="max" value="${esc(q.max ?? '')}"></div></div>
          <label class="switch"><span>Ini umur responden (dikelompokkan di dashboard)</span><input type="checkbox" data-peran="umur" ${q.peran === 'umur' || q.id === 'umur' ? 'checked' : ''}></label>`;
      }
      if (q.tipe === 'tanggal') h += `<div class="row"><div class="field grow"><label>Tanggal paling awal</label><input class="inp" type="date" data-f="min" value="${esc(q.min || '')}"></div><div class="field grow"><label>Paling akhir</label><input class="inp" type="date" data-f="max" value="${esc(q.max || '')}"></div></div>`;
      if (q.tipe === 'kotakcentang') h += `<div class="row"><div class="field grow"><label>Minimal dipilih</label><input class="inp" type="number" min="0" data-n="min_pilih" value="${esc(q.min_pilih ?? '')}"></div><div class="field grow"><label>Maksimal dipilih</label><input class="inp" type="number" min="0" data-n="max_pilih" value="${esc(q.max_pilih ?? '')}"></div></div>`;
      if (q.tipe === 'teks' || q.tipe === 'paragraf') h += `<div class="field"><label>Maks. karakter (opsional)</label><input class="inp" type="number" data-n="max" value="${esc(q.max ?? '')}"></div>`;
      if (q.tipe === 'rating') h += `<div class="field"><label>Jumlah bintang</label><input class="inp" type="number" min="3" max="10" data-n="max" value="${esc(q.max || 5)}"></div>`;
      if (q.tipe === 'skala_linear') h += `<div class="row"><div class="field grow"><label>Dari</label><input class="inp" type="number" data-n="min" value="${esc(q.min ?? 1)}"></div><div class="field grow"><label>Sampai</label><input class="inp" type="number" data-n="max" value="${esc(q.max ?? 10)}"></div></div>
        <div class="row"><div class="field grow"><label>Label kiri</label><input class="inp" data-f="lbl_min" value="${esc(q.lbl_min || '')}"></div><div class="field grow"><label>Label kanan</label><input class="inp" data-f="lbl_max" value="${esc(q.lbl_max || '')}"></div></div>`;
      if (q.tipe === 'matriks') h += optEditor(q, 'baris', 'Baris (pernyataan)');
      if (t.opsi) h += optEditor(q, 'opsi', q.tipe === 'matriks' ? 'Kolom (pilihan)' : 'Pilihan jawaban');
      if (q.tipe === 'pilihan') h += `<label class="switch"><span>Tambah opsi "Lainnya" + isian</span><input type="checkbox" data-b="lainnya" ${q.lainnya ? 'checked' : ''}></label>`;
      h += logicPanel(q, i);
      return h + tools(i);
    }

    function optEditor(q, key, title) {
      const list = q[key] || [];
      return `<div class="field"><label>${title}</label>
        ${list.map((o, j) => `<div class="opt-row"><input class="inp val" data-ov="${key}:${j}" value="${esc(o.v)}" title="Nilai"><input class="inp grow" data-ol="${key}:${j}" value="${esc(o.l)}" placeholder="Label"><button class="ibtn" data-odel="${key}:${j}" title="Hapus">${I('x')}</button></div>`).join('')}
        <div class="row"><button class="btn sm ghost" data-oadd="${key}">${I('plus')} Opsi</button><button class="btn sm line" data-obulk="${key}">Tempel banyak</button></div>
        <div class="help">Kolom kiri = nilai yang disimpan, kanan = teks yang tampil.</div></div>`;
    }

    /* ====== Editor logika lengkap ====== */
    const ya = [{ v: '1', l: 'Ya' }, { v: '0', l: 'Tidak' }];
    function sumber(i) { // pertanyaan sebelum posisi i + variabel konteks
      const list = form.pertanyaan.slice(0, i).filter(x => !Core.NON_INPUT[x.tipe]).map(x => ({ id: x.id, nama: x.id + ' — ' + String(x.label).slice(0, 46), q: x }));
      return list.concat(Object.keys(Core.KONTEKS).map(k => ({ id: k, nama: '⚙ ' + Core.KONTEKS[k], ktx: k })));
    }
    function opsiSumber(src) {
      if (!src) return null;
      if (src.ktx === '_faskes') return M.faskes.map(f => ({ v: f.id, l: f.nama }));
      if (src.ktx === '_unit') return M.units.map(u => ({ v: u.id, l: u.nama }));
      if (src.ktx === '_mode') return [{ v: 'enumerator', l: 'Enumerator' }, { v: 'responden', l: 'Responden mandiri' }, { v: 'kiosk', l: 'Kiosk' }];
      if (src.ktx === '_hari') return HARI;
      const q = src.q; if (!q) return null;
      if (q.tipe === 'ya_tidak') return ya;
      if (q.tipe === 'rating') return Array.from({ length: +q.max || 5 }, (_, k) => ({ v: String(k + 1), l: (k + 1) + ' bintang' }));
      if (q.tipe === 'skala_linear') { const a = +q.min || 0, b = +q.max || 10; return Array.from({ length: b - a + 1 }, (_, k) => ({ v: String(a + k), l: String(a + k) })); }
      return q.opsi && q.tipe !== 'matriks' ? q.opsi : null;
    }
    function opsUntuk(src) {
      if (!src) return OPS.map(o => o[0]);
      if (src.ktx === '_tanggal' || src.ktx === '_jam' || src.ktx === '_hari') return OP_ANGKA.concat(src.ktx === '_hari' ? ['salah_satu', 'bukan_salah_satu'] : []);
      if (src.ktx) return OP_TEKS;
      const t = src.q.tipe;
      if (t === 'kotakcentang') return OP_MULTI;
      if (['angka', 'desimal', 'tanggal', 'waktu', 'tanggalwaktu', 'hitung', 'rating', 'skala_linear', 'skala_ikm'].includes(t)) return OP_ANGKA.concat(['rating', 'skala_linear', 'skala_ikm'].includes(t) ? ['salah_satu'] : []);
      if (opsiSumber(src)) return OP_PILIHAN;
      return OP_TEKS.concat(['>', '<']);
    }
    function getPath(q, path) { let o = q; for (const k of path.split('.')) { if (o === undefined) return undefined; o = o[k]; } return o; }
    function setPath(q, path, v) { const ks = path.split('.'); let o = q; ks.slice(0, -1).forEach(k => { o = o[k]; }); if (v === undefined) delete o[ks[ks.length - 1]]; else o[ks[ks.length - 1]] = v; }
    function blok(q, path) { let lg = getPath(q, path); if (lg && lg.q && !lg.syarat) lg = { gabung: 'dan', syarat: [lg] }; if (!lg) lg = { gabung: 'dan', syarat: [] }; setPath(q, path, lg); return lg; }
    function rapikan(q, path) { const lg = getPath(q, path); if (lg && !(lg.syarat || []).length && !lg.pesan) setPath(q, path, undefined); }

    function nilaiInput(c, k, path, src) {
      const op = c.op || '=';
      const at = `data-cv="${path}|${k}"`;
      if (op === 'terisi' || op === 'kosong') return '<span class="grow"></span>';
      const os = opsiSumber(src);
      const isTgl = src && ((src.q && src.q.tipe === 'tanggal') || src.ktx === '_tanggal');
      const typ = isTgl ? 'date' : (src && ((src.q && ['angka', 'desimal', 'hitung'].includes(src.q.tipe)) || src.ktx === '_jam')) ? 'number' : 'text';
      if (op === 'antara') return `<input class="inp grow" type="${typ}" ${at} value="${esc(c.v ?? '')}" placeholder="dari"><input class="inp grow" type="${typ}" data-cv2="${path}|${k}" value="${esc(c.v2 ?? '')}" placeholder="sampai">`;
      if (op === 'jumlah_pilih') return `<input class="inp grow" type="number" min="1" ${at} value="${esc(c.v ?? '')}" placeholder="jumlah">`;
      if ((op === 'salah_satu' || op === 'bukan_salah_satu') && os) {
        const sel = String(c.v || '').split(/\s*[,;|]\s*/);
        return `<div class="grow chips-sel">${os.map(o => `<button type="button" class="chip ${sel.includes(String(o.v)) ? '' : 'gray'}" data-cm="${path}|${k}" data-v="${esc(o.v)}">${esc(o.l)}</button>`).join('')}</div>`;
      }
      if (os) return `<select class="inp grow" ${at}>${UI.opts(os, c.v, 'v', 'l', '— nilai —')}</select>`;
      if (isTgl) return `<input class="inp grow" type="date" ${at} value="${esc(c.v ?? '')}">`;
      return `<input class="inp grow" type="${typ}" ${at} value="${esc(c.v ?? '')}" placeholder="${op === 'salah_satu' || op === 'bukan_salah_satu' ? 'nilai1, nilai2' : 'nilai'}">`;
    }

    /* Blok syarat generik: path = 'logika' | 'akhiri' | 'validasi' | 'opsi.2.tampil' */
    function condBlock(q, path, i, judul, kosongTeks, ekstra) {
      const lg = getPath(q, path);
      const conds = lg ? (lg.syarat || (lg.q ? [lg] : [])) : [];
      const src = sumber(path === 'validasi' || path === 'akhiri' ? i + 1 : i);
      return `<div class="lg-block" data-lb="${path}"><div class="lg-title">${esc(judul)}</div>
        ${conds.length ? '' : `<div class="help" style="margin:0 0 6px">${esc(kosongTeks)}</div>`}
        ${conds.map((c, k) => {
          const s = src.find(x => x.id === c.q);
          const ops = opsUntuk(s);
          return `<div class="lg-cond">${k ? `<div class="lg-join">${(lg.gabung === 'atau') ? 'ATAU' : 'DAN'}</div>` : ''}
            <div class="row" style="gap:6px"><select class="inp grow" data-cq="${path}|${k}">${UI.opts(src, c.q, 'id', 'nama', '— pertanyaan / variabel —')}</select><button class="ibtn" data-cdel="${path}|${k}" title="Hapus syarat">${I('x')}</button></div>
            <div class="row mt" style="gap:6px;align-items:flex-start"><select class="inp" style="width:42%" data-co="${path}|${k}">${ops.map(o => `<option value="${o}" ${(c.op || '=') === o ? 'selected' : ''}>${esc(Core.OPS[o])}</option>`).join('')}</select>${nilaiInput(c, k, path, s)}</div></div>`;
        }).join('')}
        <div class="row wrap" style="gap:6px">${src.length ? `<button class="btn sm line" data-cadd="${path}">${I('plus')} Syarat</button>` : ''}
        ${conds.length > 1 ? `<div class="seg sm" style="flex:none"><button data-cg="${path}|dan" class="${lg.gabung !== 'atau' ? 'on' : ''}">Semua (DAN)</button><button data-cg="${path}|atau" class="${lg.gabung === 'atau' ? 'on' : ''}">Salah satu (ATAU)</button></div>` : ''}</div>
        ${ekstra || ''}</div>`;
    }

    function tujuanBagian(i) { // bagian sesudah posisi i
      return Core.halaman(form).filter(p => p.q && form.pertanyaan.indexOf(p.q) > i).map(p => ({ v: p.id, l: '→ ' + p.judul })).concat([{ v: '_akhir', l: '⏹ Akhir survei (kirim)' }]);
    }

    function logicPanel(q, i) {
      const tj = tujuanBagian(i);
      const hasOpt = (q.opsi && ['pilihan', 'dropdown', 'kotakcentang', 'skala_ikm'].includes(q.tipe));
      const n = [Core.normLogika(q.logika), (q.opsi || []).some(o => o.lompat || o.tampil) || q.lompat_ya || q.lompat_tidak, Core.normLogika(q.akhiri), Core.normLogika(q.validasi)].filter(Boolean).length;
      return `<details class="lg-panel" ${n || lgOpen[q.id] ? 'open' : ''} data-lp="${q.id}"><summary>${I('branch')} Logika & alur ${n ? `<span class="chip">${n} aktif</span>` : ''}</summary>
        ${condBlock(q, 'logika', i, '1 · Tampilkan pertanyaan ini jika', 'Selalu tampil. Contoh: tampilkan "Apakah Ibu sedang hamil?" hanya jika jenis kelamin = Perempuan dan umur di antara 15–49.')}
        ${hasOpt ? `<div class="lg-block"><div class="lg-title">2 · Per pilihan jawaban</div><div class="help" style="margin:0 0 6px">Lompat ke bagian tertentu bila opsi dipilih, dan/atau tampilkan opsi hanya bila syarat terpenuhi.</div>
          ${q.opsi.map((o, j) => `<div class="lg-opt"><div class="row" style="gap:6px"><b class="grow small">${esc(o.l)} <span class="muted">(${esc(o.v)})</span></b>
            <select class="inp" style="width:52%" data-oj="${j}"><option value="">Lanjut biasa</option>${tj.map(t => `<option value="${esc(t.v)}" ${o.lompat === t.v ? 'selected' : ''}>${esc(t.l)}</option>`).join('')}</select>
            <button class="btn sm ${o.tampil ? '' : 'line'}" data-otog="${j}" title="Syarat tampil opsi">${I('filter')}</button></div>
            ${o.tampil ? condBlock(q, 'opsi.' + j + '.tampil', i, 'Tampilkan opsi "' + o.l + '" jika', '') : ''}</div>`).join('')}</div>` : ''}
        ${q.tipe === 'ya_tidak' ? `<div class="lg-block"><div class="lg-title">2 · Lompat berdasarkan jawaban</div>
          ${[['lompat_ya', 'Jika Ya'], ['lompat_tidak', 'Jika Tidak']].map(x => `<div class="row" style="gap:6px;margin-bottom:6px"><b class="small" style="width:80px">${x[1]}</b><select class="inp grow" data-yj="${x[0]}"><option value="">Lanjut biasa</option>${tj.map(t => `<option value="${esc(t.v)}" ${q[x[0]] === t.v ? 'selected' : ''}>${esc(t.l)}</option>`).join('')}</select></div>`).join('')}</div>` : ''}
        ${condBlock(q, 'akhiri', i, '3 · Akhiri survei (skrining) jika', 'Tidak ada. Contoh: akhiri bila umur < 15 tahun.', Core.normLogika(q.akhiri) ? `<div class="field mt"><label>Pesan penutup</label><input class="inp" data-akp value="${esc(q.akhiri.pesan || '')}" placeholder="Terima kasih. Survei ini ditujukan untuk …"></div><label class="switch"><span class="small">Simpan respons dengan status "tidak memenuhi kriteria" (tidak dihitung di IKM)</span><input type="checkbox" data-aks ${q.akhiri.status !== 'selesai' ? 'checked' : ''}></label>` : '')}
        ${condBlock(q, 'validasi', i, '4 · Aturan validasi: jawaban dianggap benar jika', 'Tidak ada aturan khusus. Contoh: tanggal HPHT ≤ tanggal pengisian.', Core.normLogika(q.validasi) ? `<div class="field mt"><label>Pesan bila tidak sesuai</label><input class="inp" data-vp value="${esc(q.validasi.pesan || '')}" placeholder="mis. Tanggal tidak boleh di masa depan"></div>` : '')}
      </details>`;
    }

    function sectionEditor(q, i) {
      const tj = tujuanBagian(i);
      return condBlock(q, 'logika', i, 'Tampilkan bagian ini jika', 'Selalu ditampilkan. Bila syarat tidak terpenuhi, seluruh bagian dilewati.') +
        `<div class="lg-block"><div class="lg-title">Setelah bagian ini, lanjut ke</div><select class="inp" data-lanjut><option value="">Bagian berikutnya (urutan normal)</option>${tj.map(t => `<option value="${esc(t.v)}" ${q.lanjut === t.v ? 'selected' : ''}>${esc(t.l)}</option>`).join('')}</select><div class="help">Lompatan dari pilihan jawaban di bagian ini didahulukan.</div></div>`;
    }

    function hitungEditor(q, i) {
      const ids = form.pertanyaan.slice(0, i).filter(x => !Core.NON_INPUT[x.tipe]);
      let uji = '';
      if (q.rumus) { try { Core.parseRumus(q.rumus); uji = '<span class="chip ok">' + I('check') + 'Rumus valid</span>'; } catch (e) { uji = '<span class="chip bad">' + esc(e.message) + '</span>'; } }
      return `<div class="lg-block"><div class="lg-title">${I('fx')} Rumus</div>
        <textarea class="inp mono" rows="2" data-f="rumus" placeholder="mis. minggu_antara(hpht, _tanggal)">${esc(q.rumus || '')}</textarea><div class="mt" id="rm-${q.id}">${uji}</div>
        <div class="row mt" style="gap:8px"><div class="field grow"><label>Desimal</label><input class="inp" type="number" min="0" max="6" data-n="desimal" value="${esc(q.desimal ?? 2)}"></div></div>
        <label class="switch"><span>Tampilkan hasil kepada pengisi</span><input type="checkbox" data-b="tampil_nilai" ${q.tampil_nilai !== false ? 'checked' : ''}></label>
        <details><summary class="small" style="cursor:pointer;font-weight:650">Variabel & fungsi</summary><div class="small mt">
          <div class="chips-sel">${ids.map(x => `<button type="button" class="chip gray" data-ins="${x.id}">${esc(x.id)}</button>`).join('')}${Object.keys(Core.KONTEKS).map(k => `<button type="button" class="chip" data-ins="${k}" title="${esc(Core.KONTEKS[k])}">${k}</button>`).join('')}</div>
          <table class="tbl mt">${FUNGSI_BANTU.map(f => `<tr><td><code>${esc(f[0])}</code></td><td>${esc(f[1])}</td></tr>`).join('')}<tr><td><code>+ - * / ( )</code></td><td>aritmetika</td></tr><tr><td><code>= != &lt; &gt; &amp;&amp; ||</code></td><td>perbandingan & logika (dalam jika)</td></tr></table>
          <p class="help">Contoh: IMT = <code>bulat(bb / ((tb/100)*(tb/100)), 1)</code> · Umur = <code>tahun_antara(tgl_lahir, _tanggal)</code></p></div></details></div>`;
    }

        function tools(i) {
      return `<div class="qc-tools">
        <button class="btn sm line" data-act="up" ${i === 0 ? 'disabled' : ''}>${I('up')}</button>
        <button class="btn sm line" data-act="down" ${i === form.pertanyaan.length - 1 ? 'disabled' : ''}>${I('down')}</button>
        <button class="btn sm line" data-act="dup">${I('copy')} Duplikat</button>
        <button class="btn sm line" data-act="ins">${I('plus')} Sisip di bawah</button>
        <span class="grow"></span>
        <button class="btn sm danger" data-act="del">${I('trash')}</button></div>`;
    }

    function getLogic(q) {
      if (q.logika && q.logika.syarat) return q.logika;
      q.logika = { gabung: 'dan', syarat: q.logika && q.logika.q ? [q.logika] : [] };
      return q.logika;
    }
    function normLogic(q) {
      const lg = getLogic(q);
      lg.syarat = lg.syarat.filter(c => c.q || c.q === '');
      if (lg.syarat.length) { lg.q = lg.syarat[0].q; } else { delete q.logika; }
    }

    function bindCard(c, i) {
      const q = form.pertanyaan[i];
      $('[data-toggle]', c).onclick = () => { open = open === i ? -1 : i; render(); };
      if (open !== i) return;
      const rerender = () => { dirty = true; render(); };
      $$('[data-f]', c).forEach(inp => {
        const k = inp.dataset.f;
        const ev = inp.tagName === 'SELECT' ? 'change' : 'input';
        inp.addEventListener(ev, () => {
          dirty = true;
          if (k === 'id') { q.id = inp.value.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'); return; }
          if (k === 'tipe') {
            const nq = newQ(inp.value, form); nq.id = q.id; nq.label = q.label; nq.hint = q.hint; nq.wajib = q.wajib; nq.logika = q.logika; nq.akhiri = q.akhiri; nq.validasi = q.validasi;
            if (T[inp.value].opsi && q.opsi) nq.opsi = q.opsi;
            form.pertanyaan[i] = nq; render(); return;
          }
          q[k] = inp.value;
          if (k === 'label') $('.qc-lbl', c).textContent = inp.value;
        });
        if (k === 'id') inp.addEventListener('change', () => render());
      });
      $$('[data-b]', c).forEach(inp => inp.onchange = () => { q[inp.dataset.b] = inp.checked; rerender(); });
      $$('[data-n]', c).forEach(inp => inp.oninput = () => { dirty = true; q[inp.dataset.n] = inp.value === '' ? '' : Number(inp.value); });
      $$('[data-peran]', c).forEach(inp => inp.onchange = () => { q.peran = inp.checked ? 'umur' : ''; dirty = true; });
      $$('[data-ov]', c).forEach(inp => inp.oninput = () => { const [k, j] = inp.dataset.ov.split(':'); q[k][j].v = inp.value; dirty = true; });
      $$('[data-ol]', c).forEach(inp => inp.oninput = () => { const [k, j] = inp.dataset.ol.split(':'); q[k][j].l = inp.value; dirty = true; });
      $$('[data-odel]', c).forEach(b => b.onclick = () => { const [k, j] = b.dataset.odel.split(':'); q[k].splice(j, 1); rerender(); });
      $$('[data-oadd]', c).forEach(b => b.onclick = () => { const k = b.dataset.oadd; q[k] = q[k] || []; const n = q[k].length + 1; q[k].push({ v: String(n), l: (k === 'baris' ? 'Baris ' : 'Opsi ') + n }); rerender(); });
      $$('[data-obulk]', c).forEach(b => b.onclick = () => {
        const k = b.dataset.obulk;
        const s = UI.sheet(`<p class="small muted" style="margin-top:0">Satu opsi per baris. Format: <code>label</code> atau <code>nilai|label</code>.</p><textarea class="inp" rows="8" id="bulk">${esc((q[k] || []).map(o => o.v + '|' + o.l).join('\n'))}</textarea><button class="btn block mt" id="bulk-ok">Terapkan</button>`, { title: 'Tempel daftar opsi' });
        $('#bulk-ok', s).onclick = () => {
          q[k] = $('#bulk', s).value.split('\n').map(x => x.trim()).filter(Boolean).map((x, j) => { const p = x.split('|'); return p.length > 1 ? { v: p[0].trim(), l: p.slice(1).join('|').trim() } : { v: String(j + 1), l: x }; });
          s.remove(); rerender();
        };
      });
      // logika (generik berdasarkan path)
      const sp = v => { const [p, k] = v.split('|'); return [p, +k]; };
      $$('[data-cq]', c).forEach(x => x.onchange = () => { const [p, k] = sp(x.dataset.cq); const lg = blok(q, p); lg.syarat[k] = { q: x.value, op: '=', v: '' }; const src = sumber(i + 1).find(y => y.id === x.value); const ops = opsUntuk(src); if (!ops.includes('=')) lg.syarat[k].op = ops[0]; rerender(); });
      $$('[data-co]', c).forEach(x => x.onchange = () => { const [p, k] = sp(x.dataset.co); const cd = blok(q, p).syarat[k]; cd.op = x.value; if (['salah_satu', 'bukan_salah_satu', 'antara'].includes(x.value)) { cd.v = ''; delete cd.v2; } rerender(); });
      $$('[data-cv]', c).forEach(x => x.addEventListener(x.tagName === 'SELECT' ? 'change' : 'input', () => { const [p, k] = sp(x.dataset.cv); const cd = blok(q, p).syarat[k]; cd.v = x.type === 'number' && x.value !== '' ? Number(x.value) : x.value; dirty = true; }));
      $$('[data-cv2]', c).forEach(x => x.oninput = () => { const [p, k] = sp(x.dataset.cv2); const cd = blok(q, p).syarat[k]; cd.v2 = x.type === 'number' && x.value !== '' ? Number(x.value) : x.value; dirty = true; });
      $$('[data-cm]', c).forEach(x => x.onclick = () => { const [p, k] = sp(x.dataset.cm); const cd = blok(q, p).syarat[k]; const set = new Set(String(cd.v || '').split(/\s*[,;|]\s*/).filter(Boolean)); set.has(x.dataset.v) ? set.delete(x.dataset.v) : set.add(x.dataset.v); cd.v = Array.from(set).join(','); x.classList.toggle('gray'); dirty = true; });
      $$('[data-cdel]', c).forEach(x => x.onclick = () => { const [p, k] = sp(x.dataset.cdel); blok(q, p).syarat.splice(k, 1); if (p !== 'akhiri' && p !== 'validasi') rapikan(q, p); else if (!getPath(q, p).syarat.length) setPath(q, p, undefined); rerender(); });
      $$('[data-cadd]', c).forEach(x => x.onclick = () => { const p = x.dataset.cadd; const lg = blok(q, p); const src = sumber(p === 'akhiri' || p === 'validasi' ? i + 1 : i).filter(y => !y.ktx); const def = p === 'akhiri' || p === 'validasi' ? q.id : (src[src.length - 1] || { id: '_mode' }).id; lg.syarat.push({ q: def, op: '=', v: '' }); lgOpen[q.id] = 1; rerender(); });
      $$('[data-cg]', c).forEach(x => x.onclick = () => { const [p, g] = x.dataset.cg.split('|'); blok(q, p).gabung = g; rerender(); });
      $$('[data-oj]', c).forEach(x => x.onchange = () => { const o = q.opsi[+x.dataset.oj]; if (x.value) o.lompat = x.value; else delete o.lompat; rerender(); });
      $$('[data-otog]', c).forEach(x => x.onclick = () => { const o = q.opsi[+x.dataset.otog]; if (o.tampil) delete o.tampil; else { const src = sumber(i).filter(y => !y.ktx); o.tampil = { gabung: 'dan', syarat: [{ q: (src[src.length - 1] || { id: '_mode' }).id, op: '=', v: '' }] }; } lgOpen[q.id] = 1; rerender(); });
      $$('[data-yj]', c).forEach(x => x.onchange = () => { if (x.value) q[x.dataset.yj] = x.value; else delete q[x.dataset.yj]; rerender(); });
      const akp = $('[data-akp]', c); if (akp) akp.oninput = () => { q.akhiri.pesan = akp.value; dirty = true; };
      const aks = $('[data-aks]', c); if (aks) aks.onchange = () => { q.akhiri.status = aks.checked ? 'tidak_memenuhi' : 'selesai'; dirty = true; };
      const vp = $('[data-vp]', c); if (vp) vp.oninput = () => { q.validasi.pesan = vp.value; dirty = true; };
      const ln = $('[data-lanjut]', c); if (ln) ln.onchange = () => { if (ln.value) q.lanjut = ln.value; else delete q.lanjut; rerender(); };
      const lp = $('[data-lp]', c); if (lp) lp.addEventListener('toggle', () => { lgOpen[q.id] = lp.open ? 1 : 0; });
      $$('[data-ins]', c).forEach(x => x.onclick = () => { const ta = $('[data-f="rumus"]', c); const p0 = ta.selectionStart ?? ta.value.length; ta.value = ta.value.slice(0, p0) + x.dataset.ins + ta.value.slice(ta.selectionEnd ?? p0); q.rumus = ta.value; ta.focus(); dirty = true; });
      const rm = $('[data-f="rumus"]', c); if (rm) rm.addEventListener('input', () => { const out = $('#rm-' + q.id, c); try { Core.parseRumus(rm.value); out.innerHTML = '<span class="chip ok">' + I('check') + 'Rumus valid</span>'; } catch (e) { out.innerHTML = '<span class="chip bad">' + esc(e.message) + '</span>'; } });
      // alat
      $$('[data-act]', c).forEach(b => b.onclick = async () => {
        const a = b.dataset.act; const P = form.pertanyaan;
        if (a === 'up' && i > 0) { [P[i - 1], P[i]] = [P[i], P[i - 1]]; open = i - 1; }
        if (a === 'down' && i < P.length - 1) { [P[i + 1], P[i]] = [P[i], P[i + 1]]; open = i + 1; }
        if (a === 'dup') { const cp = JSON.parse(JSON.stringify(q)); cp.id = q.id + '_2'; while (P.some(x => x.id === cp.id)) cp.id += '_'; P.splice(i + 1, 0, cp); open = i + 1; }
        if (a === 'ins') { palette(i + 1); return; }
        if (a === 'del') { if (!(await UI.confirm('Hapus pertanyaan ini?', 'Hapus', true))) return; P.splice(i, 1); open = -1; }
        rerender();
      });
    }

    function palette(at) {
      const groups = {};
      Object.keys(T).forEach(k => (groups[T[k].grup] = groups[T[k].grup] || []).push(k));
      const s = UI.sheet(`<div class="palette">${Object.keys(groups).map(g => `<div class="pg">${g}</div>` + groups[g].map(k => `<button data-k="${k}"><b>${T[k].ico}</b>${T[k].label}</button>`).join('')).join('')}</div>`, { title: 'Pilih jenis pertanyaan' });
      $$('[data-k]', s).forEach(b => b.onclick = () => {
        const q = newQ(b.dataset.k, form);
        form.pertanyaan.splice(at, 0, q);
        open = at; dirty = true; s.remove(); render();
        setTimeout(() => { const c = $(`.qcard[data-i="${at}"]`, el); if (c) c.scrollIntoView({ behavior: 'smooth', block: 'start' }); }, 50);
      });
    }

    /* ---------- Tab Pengaturan ---------- */
    function renderSettings(body) {
      const fk = M.faskes;
      const mode = form.faskes_mode || (form.faskes_ids && form.faskes_ids.length === 1 ? 'satu' : 'banyak');
      const selF = form.faskes_ids || [];
      const unitPool = M.units.filter(u => !selF.length || selF.includes(u.faskes_id));
      const n = Core.sampelKrejcie(form.populasi);
      body.innerHTML = `<div class="card">
        <div class="field"><label>Judul survei *</label><input class="inp" data-s="judul" value="${esc(form.judul || '')}"></div>
        <div class="field"><label>Deskripsi / pengantar</label><textarea class="inp" data-s="deskripsi">${esc(form.deskripsi || '')}</textarea></div>
        <div class="field"><label>Jenis instrumen</label><div class="seg" data-seg="tipe"><button data-v="standar" class="${form.tipe === 'standar' ? 'on' : ''}">Standar PermenPAN-RB</button><button data-v="custom" class="${form.tipe !== 'standar' ? 'on' : ''}">Instrumen baru</button></div></div>
        <div class="field"><label>Periode survei</label><select class="inp" data-s="periode_id">${UI.opts(M.periods, form.periode_id, 'id', 'nama', '— Pilih periode —')}</select><div class="help">Respons disimpan di spreadsheet terpisah per periode.</div></div>
        <div class="field"><label>Status</label><div class="seg" data-seg="status">${['draft', 'aktif', 'ditutup'].map(s => `<button data-v="${s}" class="${(form.status || 'draft') === s ? 'on' : ''}">${s[0].toUpperCase() + s.slice(1)}</button>`).join('')}</div></div>
      </div>
      <div class="card"><h3>Cakupan fasilitas</h3>
        <div class="seg" data-seg="faskes_mode"><button data-v="satu" class="${mode === 'satu' ? 'on' : ''}">1 instrumen – 1 fasilitas</button><button data-v="banyak" class="${mode === 'banyak' ? 'on' : ''}">1 instrumen – banyak fasilitas</button></div>
        <div class="help mt">${mode === 'satu' ? 'Pilih satu fasilitas.' : 'Centang fasilitas yang ikut. Kosongkan semua = seluruh fasilitas.'}</div>
        <div class="mt">${fk.map(f => `<label class="opt ${mode === 'banyak' ? 'multi' : ''} ${selF.includes(f.id) ? 'on' : ''}" data-fk="${f.id}"><span class="dot"></span><span class="grow">${esc(f.nama)}</span><span class="chip gray">${esc(f.jenis)}</span></label>`).join('') || '<p class="muted">Belum ada data fasilitas. Tambahkan di menu Faskes & Unit.</p>'}</div>
        <label class="switch mt"><span>Unit layanan wajib dipilih</span><input type="checkbox" data-sb="unit_wajib" ${form.unit_wajib ? 'checked' : ''}></label>
        <details><summary class="small" style="cursor:pointer;font-weight:650">Batasi unit layanan tertentu (${(form.unit_ids || []).length || 'semua'})</summary>
          <div class="mt">${unitPool.map(u => `<label class="opt multi ${(form.unit_ids || []).includes(u.id) ? 'on' : ''}" data-un="${u.id}"><span class="dot"></span><span class="grow">${esc(u.nama)}</span><span class="small muted">${esc(Master.faskesName(u.faskes_id))}</span></label>`).join('')}</div>
        </details>
      </div>
      <div class="card"><h3>Mode pengisian</h3>
        ${[['enumerator', 'Enumerator (petugas, mendukung offline)'], ['responden', 'Responden mandiri (link / QR / WhatsApp)'], ['kiosk', 'Kiosk / tablet di ruang tunggu']].map(m => { const ok = !PK.mode || PK.mode.includes(m[0]); return `<label class="switch"><span>${m[1]}${ok ? '' : ` <span class="chip gray">tidak termasuk paket ${esc(PK.nama)}</span>`}</span><input type="checkbox" data-mode="${m[0]}" ${(form.mode_input || []).includes(m[0]) && ok ? 'checked' : ''} ${ok ? '' : 'disabled'}></label>`; }).join('')}
        ${PJ && !PJ.isi_publik ? `<div class="help">Pengisian publik proyek ini dimatikan — link/QR/kiosk hanya berlaku bila diaktifkan di Pengaturan proyek.</div>` : ''}
        <label class="switch"><span>Tampilkan form ini di dashboard publik${PJ && !PJ.dashboard_publik ? ' <span class="chip gray">dashboard publik proyek nonaktif</span>' : ''}</span><input type="checkbox" data-sb="dashboard_publik" ${form.dashboard_publik ? 'checked' : ''}></label>
      </div>
      <div class="card"><h3>Persetujuan & sampel</h3>
        <div class="field"><label>Teks persetujuan (informed consent, UU PDP)</label><textarea class="inp" data-s="persetujuan">${esc(form.persetujuan || '')}</textarea><div class="help">Kosongkan jika tidak memakai persetujuan.</div></div>
        <div class="field"><label>Populasi (jumlah pengguna layanan per periode)</label><input class="inp" type="number" data-sn="populasi" value="${esc(form.populasi || '')}"><div class="help" id="b-sampel">Sampel minimum (Krejcie & Morgan): <b>${n ? fmt.n(n) + ' responden' : '-'}</b></div></div>
      </div>`;
      $$('[data-s]', body).forEach(i => i.addEventListener(i.tagName === 'SELECT' ? 'change' : 'input', () => { form[i.dataset.s] = i.value; dirty = true; }));
      $$('[data-sn]', body).forEach(i => i.oninput = () => { form[i.dataset.sn] = Number(i.value); const k = Core.sampelKrejcie(i.value); $('#b-sampel', body).innerHTML = 'Sampel minimum (Krejcie & Morgan): <b>' + (k ? fmt.n(k) + ' responden' : '-') + '</b>'; dirty = true; });
      $$('[data-sb]', body).forEach(i => i.onchange = () => { form[i.dataset.sb] = i.checked; dirty = true; });
      $$('[data-mode]', body).forEach(i => i.onchange = () => { const s = new Set(form.mode_input || []); i.checked ? s.add(i.dataset.mode) : s.delete(i.dataset.mode); form.mode_input = Array.from(s); dirty = true; });
      $$('[data-seg]', body).forEach(sg => $$('button', sg).forEach(b => b.onclick = () => {
        form[sg.dataset.seg] = b.dataset.v; dirty = true;
        if (sg.dataset.seg === 'faskes_mode' && b.dataset.v === 'satu') form.faskes_ids = (form.faskes_ids || []).slice(0, 1);
        renderSettings(body);
      }));
      $$('[data-fk]', body).forEach(o => o.onclick = e => {
        e.preventDefault(); const id = o.dataset.fk;
        let s = form.faskes_ids || [];
        if ((form.faskes_mode || mode) === 'satu') s = [id];
        else s = s.includes(id) ? s.filter(x => x !== id) : s.concat(id);
        form.faskes_ids = s; dirty = true; renderSettings(body);
      });
      $$('[data-un]', body).forEach(o => o.onclick = e => {
        e.preventDefault(); const id = o.dataset.un; const s = form.unit_ids || [];
        form.unit_ids = s.includes(id) ? s.filter(x => x !== id) : s.concat(id); dirty = true; o.classList.toggle('on');
      });
    }

    /* ---------- Tab Pratinjau ---------- */
    function renderPreview(body) {
      body.innerHTML = '<div id="b-prev" style="margin:0 -16px"></div>';
      const fk = form.faskes_ids && form.faskes_ids.length ? M.faskes.filter(f => form.faskes_ids.includes(f.id)) : M.faskes;
      Renderer.mount($('#b-prev', body), {
        form, faskes: fk, units: M.units, mode: 'responden', settings: M.settings, preview: true,
        onSubmit: async () => { UI.toast('Pratinjau: jawaban tidak disimpan'); }
      });
    }

    render();
    return { isDirty: () => dirty };
  }

  return { mount, newQ };
})();
