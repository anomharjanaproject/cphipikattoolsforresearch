/* tour.js — tur terpandu & tips untuk setiap halaman.
 * Tur tampil otomatis saat halaman pertama kali dibuka; tombol "?" memutarnya kembali.
 * Langkah: { el: selector (opsional), judul, isi, ico }  — bila el tidak ditemukan, langkah dilewati
 * kecuali tidak punya el (kartu di tengah layar). */
const Tour = (() => {
  let cur = null;
  const seenKey = k => 'skm_tour_' + k;
  const seen = k => { try { return localStorage.getItem(seenKey(k)) === '1'; } catch (e) { return true; } };
  const mark = k => { try { localStorage.setItem(seenKey(k), '1'); } catch (e) { } };

  function stop(done) {
    if (!cur) return;
    if (done !== false) mark(cur.key);
    cur.root.remove(); window.removeEventListener('resize', cur.place); window.removeEventListener('scroll', cur.place, true);
    const cb = cur.onEnd; cur = null; if (cb && done !== false) setTimeout(cb, 250);
  }

  function start(key, steps, opts = {}) {
    stop(false);
    steps = steps.filter(s => !s.el || document.querySelector(s.el));
    if (!steps.length) return;
    const root = document.createElement('div');
    root.className = 'tour';
    root.innerHTML = `<div class="tour-hole"></div><div class="tour-pop" role="dialog" aria-live="polite"></div>`;
    document.body.appendChild(root);
    const hole = root.querySelector('.tour-hole'), pop = root.querySelector('.tour-pop');
    let i = 0;
    cur = { key, root, onEnd: opts.onEnd, place: () => place() };

    function place() {
      const s = steps[i], el = s.el && document.querySelector(s.el);
      const vw = window.innerWidth, vh = window.innerHeight;
      if (!el) { hole.style.cssText = 'left:50%;top:50%;width:0;height:0'; pop.classList.add('center'); pop.style.cssText = ''; return; }
      pop.classList.remove('center');
      const r = el.getBoundingClientRect(), pad = 6;
      hole.style.cssText = `left:${r.left - pad}px;top:${r.top - pad}px;width:${r.width + pad * 2}px;height:${r.height + pad * 2}px`;
      const pw = Math.min(340, vw - 24), ph = pop.offsetHeight || 180;
      let top = r.bottom + 14;
      if (top + ph > vh - 10) top = Math.max(10, r.top - ph - 14);
      if (top < 10) top = Math.min(vh - ph - 10, r.bottom + 14);
      const left = Math.min(Math.max(12, r.left + r.width / 2 - pw / 2), vw - pw - 12);
      pop.style.cssText = `top:${top}px;left:${left}px;width:${pw}px`;
    }
    function show() {
      const s = steps[i], el = s.el && document.querySelector(s.el);
      pop.innerHTML = `<div class="tour-head">${s.ico ? `<span class="tour-ico">${I(s.ico)}</span>` : ''}<b>${esc(s.judul)}</b><button class="tour-x" aria-label="Tutup">${I('x')}</button></div>
        <div class="tour-body">${s.isi}</div>
        <div class="tour-foot"><span class="tour-dots">${steps.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</span>
          ${i ? `<button class="btn sm line" data-t="prev">Kembali</button>` : `<button class="btn sm line" data-t="skip">Lewati</button>`}
          <button class="btn sm" data-t="next">${i === steps.length - 1 ? (opts.akhir || 'Mengerti!') : 'Lanjut'}</button></div>`;
      pop.querySelector('.tour-x').onclick = () => stop();
      pop.querySelectorAll('[data-t]').forEach(b => b.onclick = () => {
        const t = b.dataset.t;
        if (t === 'skip') return stop();
        if (t === 'prev') { i--; return show(); }
        if (i < steps.length - 1) { i++; return show(); }
        stop(); if (opts.selesai) opts.selesai();
      });
      if (el) { const r = el.getBoundingClientRect(); if (r.top < 70 || r.bottom > window.innerHeight - 90) el.scrollIntoView({ block: 'center' }); }
      requestAnimationFrame(() => { place(); requestAnimationFrame(place); });
    }
    root.addEventListener('click', e => { if (e.target === root || e.target === hole) { /* klik di luar: tetap di tur */ } });
    window.addEventListener('resize', cur.place); window.addEventListener('scroll', cur.place, true);
    show();
  }

  /* ---------- Isi tips per halaman ---------- */
  const S = (el, judul, isi, ico) => ({ el, judul, isi, ico });
  const NAV = [
    S('.bnav a:nth-child(1)', 'Beranda', 'Ketuk <b>Beranda</b> untuk kembali ke semua proyekmu.', 'home'),
    S('.bnav a:nth-child(2)', 'Proyek ini', 'Ketuk <b>Proyek ini</b> untuk kembali ke panduan 5 langkah proyek yang sedang dibuka.', 'folder'),
    S('.bnav .fab', 'Tombol utama', 'Tombol bulat di tengah adalah jalan pintas tercepat, misalnya untuk <b>mengisi survei</b>.', 'plus'),
    S('.bnav a[href="#/antrean"]', 'Sinkron', 'Jawaban yang diisi tanpa internet menunggu di sini, lalu terkirim sendiri saat internet tersambung.', 'sync')
  ];
  const TIPS = {
    landing: () => [
      S(null, 'Selamat datang di Survey Master!', 'Aplikasi ini membantu Puskesmas dan Rumah Sakit bertanya kepada pasien: <b>“Apakah kamu puas dengan layanan kami?”</b> lalu membuat laporannya secara otomatis.', 'heart'),
      S('#l-isi', 'Mau mengisi survei?', 'Kalau kamu pasien atau pengunjung, ketuk di sini untuk memberi penilaian.', 'clip'),
      S('#lp-paket', 'Pilih paket', 'Untuk instansi: lihat paket layanan. Ketuk salah satu kartu untuk melihat detail dan contoh penggunaannya.', 'gift'),
      S('.lh-top .btn', 'Sudah punya akun?', 'Ketuk <b>Masuk</b> untuk membuka proyekmu.', 'lock')
    ],
    paket: () => [
      S('.pk-cta', 'Mulai dari sini', 'Pesan paket atau hubungi tim kami bila masih ada yang ingin ditanyakan.', 'cart'),
      S('.uc', 'Contoh penggunaan', 'Baca contoh nyata agar kamu tahu paket ini cocok atau tidak.', 'doc')
    ],
    login: () => [S('#l-form', 'Masuk', 'Tulis email dan password yang kamu pakai saat mendaftar, lalu ketuk <b>Masuk</b>.', 'lock')],
    daftar: () => [
      S('#d-type', 'Pilih jenis akun', '<b>Project Koordinator</b> = kamu yang membuat dan mengatur survei.<br><b>Anggota Tim</b> = kamu membantu proyek milik orang lain.', 'user'),
      S('#d-go', 'Kirim', 'Setelah dikirim, admin akan memeriksa pendaftaranmu.', 'check')
    ],
    home: () => {
      const u = Session.user || {};
      return [
        S(null, 'Ini ruang kerjamu', 'Semua survei dikelompokkan dalam <b>proyek</b>. Satu proyek = satu kegiatan survei, misalnya “SKM Puskesmas Semester I”.', 'folder'),
        S('#w-sum', 'Ringkasan', 'Di sini terlihat jumlah proyek, jumlah jawaban yang sudah masuk, dan tugas yang harus kamu kerjakan.', 'chart'),
        S('.pj-card', 'Kartu proyek', 'Setiap kartu menunjukkan <b>langkah</b> proyek saat ini dan tombol untuk melanjutkan. Ketuk kartu untuk membukanya.', 'brief'),
        ...(u.role === 'koordinator' || u.role === 'superadmin' ? [S('#w-new', 'Buat proyek baru', 'Ketuk tombol ini untuk memulai survei baru.', 'plus')] : []),
        S('.tour-help', 'Butuh bantuan?', 'Ketuk tombol <b>?</b> kapan saja untuk melihat tips halaman yang sedang dibuka.', 'help')
      ];
    },
    p: () => [
      S('.step-now', 'Apa yang harus dikerjakan?', 'Kotak ini selalu memberi tahu <b>satu hal berikutnya</b> yang perlu kamu kerjakan. Ketuk tombol besarnya!', 'rocket'),
      S('.stepper', '5 langkah survei', 'Setiap survei melewati 5 langkah: <b>Siapkan → Kumpulkan → Periksa → Laporkan → Selesai</b>. Ketuk lingkaran untuk melihat isi langkahnya.', 'branch'),
      S('.ceklist', 'Daftar periksa', 'Centang hijau muncul sendiri ketika pekerjaan sudah beres. Ketuk baris yang belum dicentang untuk mengerjakannya.', 'check'),
      S('[data-steptour]', 'Tur langkah', 'Ketuk <b>Lihat cara</b> untuk tur lengkap langkah ini.', 'help'),
      S('.menu-grup', 'Semua menu', 'Menu dikelompokkan sesuai langkahnya agar mudah dicari.', 'build'),
      ...NAV
    ],
    tugas: () => [
      S(null, 'Papan tugas', 'Tugas dibagi menjadi 3 kolom: <b>Belum</b>, <b>Sedang dikerjakan</b>, dan <b>Selesai</b>.', 'kanban'),
      S('#tk-f', 'Lihat tugasmu', 'Pilih <b>Tugas saya</b> untuk melihat tugas milikmu saja.', 'user'),
      S('.tk-card', 'Kartu tugas', 'Ketuk kartu untuk mengubah status atau mengisi capaian, misalnya “18 dari 40 responden”.', 'task'),
      S('#tk-add', 'Tambah tugas', 'Koordinator dan Data Manager dapat membuat tugas baru dan menentukan siapa yang mengerjakannya.', 'plus')
    ],
    anggota: () => [
      S('.list', 'Anggota tim', 'Orang-orang yang bisa membuka proyek ini beserta perannya.', 'team'),
      S('#ag-inv', 'Undang lewat tautan', 'Buat tautan, lalu kirim lewat WhatsApp. Orang yang membuka tautan bisa langsung mendaftar dan bergabung.', 'link'),
      S('#ag-add', 'Tambah lewat email', 'Kalau temanmu sudah punya akun, tambahkan saja emailnya.', 'plus'),
      S('.tbl', 'Siapa boleh apa', 'Tabel ini menjelaskan apa saja yang boleh dilakukan setiap peran.', 'shield')
    ],
    isi: () => [
      S(null, 'Isi survei', 'Pilih kuesioner, lalu wawancarai responden. Bisa dipakai <b>tanpa internet</b>.', 'clip'),
      S('.list .li', 'Pilih kuesioner', 'Ketuk kuesioner yang ingin diisi.', 'clip'),
      S('#i-ref', 'Perbarui', 'Ketuk ini bila kuesioner baru belum muncul.', 'sync')
    ],
    antrean: () => [
      S(null, 'Antrean kiriman', 'Jawaban yang diisi saat offline disimpan dulu di HP/tablet ini.', 'sync'),
      S('#a-push', 'Kirim sekarang', 'Ketuk bila sudah ada internet. Biasanya terkirim sendiri.', 'upl'),
      S('#a-bak', 'Cadangan', 'Unduh cadangan supaya data tetap aman bila HP bermasalah.', 'dl')
    ],
    'kiosk-setup': () => [
      S(null, 'Mode kiosk', 'Tablet dipasang di ruang tunggu. Pasien mengisi sendiri, lalu layar kembali ke awal otomatis.', 'tablet'),
      S('#k-fk', 'Kunci tempat', 'Pilih Puskesmas/RS dan unitnya supaya pasien tidak perlu memilih.', 'hosp'),
      S('#k-go', 'Mulai', 'Ketuk untuk membuka layar kiosk.', 'chev')
    ],
    dashboard: () => [
      S(null, 'Dashboard hasil', 'Di sini terlihat seberapa puas pasien dalam bentuk angka dan grafik.', 'pie'),
      S('.filters', 'Saring data', 'Pilih tempat, unit, atau tanggal untuk melihat hasil yang lebih khusus.', 'filter'),
      S('.mutu', 'Nilai mutu', '<b>A</b> = Sangat Baik, <b>B</b> = Baik, <b>C</b> = Kurang Baik, <b>D</b> = Tidak Baik.', 'star'),
      S('canvas', 'Grafik', 'Setiap batang menunjukkan jumlah orang (n) dan persentasenya (%).', 'chart')
    ],
    laporan: () => [
      S(null, 'Laporan otomatis', 'Aplikasi menulis laporan lengkap Bab I–V untukmu.', 'doc'),
      S('#lp-form', 'Pilih survei', 'Pilih kuesioner yang ingin dilaporkan.', 'clip'),
      S('#lp-jl', 'Jenis laporan', '<b>Lengkap</b> = banyak penjelasan dan daftar pustaka. <b>Ringkas</b> = lebih pendek.', 'doc'),
      S('#lp-go', 'Buat laporan', 'Ketuk untuk membuat laporan, lalu unduh sebagai PDF, Word, atau Excel.', 'dl')
    ],
    data: () => [
      S(null, 'Data jawaban', 'Semua jawaban yang masuk ada di sini.', 'table'),
      S('#d-q', 'Cari', 'Cari jawaban tertentu dengan mengetik kata kunci.', 'filter'),
      S('#d-body .li, #d-body tr', 'Periksa jawaban', 'Ketuk satu jawaban untuk menandainya <b>Valid</b> atau <b>Ditolak</b>, atau memperbaikinya.', 'check'),
      S('#d-exp', 'Unduh', 'Unduh semua data ke Excel.', 'dl')
    ],
    impor: () => [
      S(null, 'Pindahkan data lama', 'Punya data survei dari Google Form atau Excel? Masukkan ke sini agar ikut muncul di dashboard dan laporan.', 'upl'),
      S('#im-tpl', 'Contoh berkas', 'Unduh contoh berkas Excel supaya kolomnya pas.', 'dl'),
      S('#im-file', 'Pilih berkas', 'Pilih berkas Excel/CSV milikmu. Kolomnya akan dicocokkan otomatis.', 'upl')
    ],
    forms: () => [
      S(null, 'Daftar kuesioner', 'Kuesioner = daftar pertanyaan untuk pasien.', 'build'),
      S('#fm-new', 'Buat kuesioner', 'Buat kuesioner baru atau pakai template SKM standar.', 'plus'),
      S('.list .li', 'Ubah kuesioner', 'Ketuk kuesioner untuk mengubah pertanyaan atau menyalakannya (status <b>Aktif</b>).', 'edit')
    ],
    builder: () => [
      S('#b-tabs', 'Tiga bagian', '<b>Pertanyaan</b> = isi kuesioner. <b>Pengaturan</b> = judul, status Aktif, cara mengisi. <b>Pratinjau</b> = coba isi sendiri.', 'build'),
      S('.qcard', 'Kartu pertanyaan', 'Ketuk kartu untuk mengubah teks, jenis jawaban, dan pilihannya.', 'edit'),
      S('.lg-badges', 'Tanda logika', 'Label biru menunjukkan pertanyaan yang muncul hanya dalam kondisi tertentu (skip logic).', 'branch'),
      S('#b-add', 'Tambah pertanyaan', 'Pilih jenis pertanyaan: pilihan, angka, tanggal, bintang, foto, dan lainnya.', 'plus'),
      S('#b-save', 'Jangan lupa simpan', 'Ketuk <b>Simpan</b> setelah selesai mengubah.', 'check')
    ],
    bagikan: () => [
      S(null, 'Sebarkan survei', 'Bagikan tautan atau QR code agar pasien bisa mengisi sendiri dari HP mereka.', 'qr'),
      S('#s-f', 'Pilih kuesioner', 'Pilih kuesioner yang ingin dibagikan.', 'clip'),
      S('#s-qr', 'QR code', 'Cetak QR ini dan tempel di ruang tunggu.', 'qr'),
      S('#s-wa', 'WhatsApp', 'Kirim tautan survei lewat WhatsApp.', 'wa')
    ],
    embed: () => [S(null, 'Tampilkan di website', 'Salin kode ini ke website instansi agar masyarakat bisa melihat hasil survei.', 'code')],
    periode: () => [
      S(null, 'Periode survei', 'Periode = rentang waktu survei, misalnya “Semester I 2027”. Jawaban disimpan terpisah per periode.', 'cal'),
      S('#p-add', 'Tambah periode', 'Ketuk untuk membuat periode baru.', 'plus')
    ],
    faskes: () => [
      S(null, 'Tempat layanan', 'Masukkan Puskesmas/RS dan unit layanannya (Pendaftaran, Poli Umum, Farmasi, …).', 'hosp'),
      S('#f-add', 'Tambah tempat', 'Ketuk untuk menambah Puskesmas atau Rumah Sakit.', 'plus'),
      S('.list .li', 'Atur unit', 'Ketuk tempat layanan untuk menambah unit-unitnya. Ada tombol isi otomatis unit standar.', 'build')
    ],
    pengguna: () => [
      S('#u-tabs', 'Persetujuan akun', 'Tab <b>Menunggu</b> berisi pendaftar baru. Ketuk nama untuk menyetujui dan memilih paketnya.', 'users'),
      S('#u-add', 'Tambah akun', 'Buat akun langsung dengan password sementara.', 'plus')
    ],
    pesanan: () => [S(null, 'Pesanan paket', 'Pesanan dari halaman paket masuk ke sini. Ketuk untuk menghubungi pemesan dan mengubah statusnya.', 'cart')],
    pengaturan: () => [S(null, 'Pengaturan aplikasi', 'Ubah nama aplikasi, logo, warna, dan kop laporan umum.', 'gear')],
    profil: () => [S('.list', 'Profil', 'Ganti password, lihat paket, atau keluar dari aplikasi.', 'user')]
  };

  /* Tur rinci per langkah proyek (dipakai di halaman proyek) */
  const LANGKAH = [
    { judul: 'Langkah 1 · Siapkan', ico: 'build', slide: [
      ['Apa itu menyiapkan?', 'Sebelum bertanya kepada pasien, kita siapkan dulu <b>tempatnya</b> (Puskesmas/RS dan unit layanan) dan <b>pertanyaannya</b> (kuesioner).', 'build'],
      ['1. Tempat layanan', 'Masukkan nama Puskesmas/RS lalu unit layanannya, misalnya Pendaftaran, Poli Umum, Farmasi.', 'hosp', 'a.tile[href="#/faskes"]'],
      ['2. Kuesioner', 'Paling mudah: pakai <b>Instrumen Standar</b>, sudah berisi 9 pertanyaan resmi SKM. Bisa juga membuat pertanyaan sendiri.', 'star', 'a.tile[href="#/forms/new?tpl=standar"]'],
      ['3. Nyalakan', 'Buka kuesioner → Pengaturan → ubah status menjadi <b>Aktif</b> → Simpan. Kuesioner baru bisa diisi setelah aktif.', 'check', 'a.tile[href="#/forms"]'],
      ['4. Ajak tim (boleh dilewati)', 'Undang teman yang akan membantu mewawancarai pasien.', 'team', 'a.tile[href="#/anggota"]']
    ] },
    { judul: 'Langkah 2 · Kumpulkan jawaban', ico: 'clip', slide: [
      ['Saatnya bertanya!', 'Ada 3 cara mengumpulkan jawaban. Boleh dipakai bersamaan.', 'clip'],
      ['Cara 1: Wawancara', 'Petugas membuka <b>Isi Survei</b> lalu menanyakan pertanyaan kepada pasien. Tetap bisa dipakai tanpa internet.', 'clip', 'a.tile[href="#/isi"]'],
      ['Cara 2: QR code', 'Cetak QR code lalu tempel di ruang tunggu. Pasien memindai QR dan mengisi di HP-nya sendiri.', 'qr', 'a.tile[href="#/bagikan"]'],
      ['Cara 3: Tablet kiosk', 'Pasang tablet di ruang tunggu. Setelah satu pasien selesai, layar kembali ke awal untuk pasien berikutnya.', 'tablet', 'a.tile[href="#/kiosk-setup"]'],
      ['Berapa banyak?', 'Batang kemajuan menunjukkan jumlah jawaban yang sudah masuk dibandingkan target sampel.', 'chart', '.target-bar']
    ] },
    { judul: 'Langkah 3 · Periksa data', ico: 'table', slide: [
      ['Periksa jawabannya', 'Pastikan jawaban yang masuk benar dan tidak ganda.', 'table'],
      ['Data Respons', 'Buka setiap jawaban, tandai <b>Valid</b> bila benar atau <b>Ditolak</b> bila salah atau ganda.', 'check', 'a.tile[href="#/data"]'],
      ['Lihat dashboard', 'Lihat nilai kepuasan (IKM) dan grafiknya. Unsur yang nilainya rendah perlu diperbaiki.', 'pie', 'a.tile[href="#/dashboard"]']
    ] },
    { judul: 'Langkah 4 · Buat laporan', ico: 'doc', slide: [
      ['Laporan otomatis', 'Aplikasi menulis laporan Bab I–V untukmu, lengkap dengan kop dan tanda tangan.', 'doc', 'a.tile[href="#/laporan"]'],
      ['Unduh & bagikan', 'Unduh sebagai PDF/Word/Excel. Kamu juga bisa menampilkan hasilnya di website lewat menu Embed.', 'dl']
    ] },
    { judul: 'Langkah 5 · Selesai', ico: 'check', slide: [
      ['Hebat, survei selesai!', 'Gunakan hasilnya untuk memperbaiki layanan. Untuk survei berikutnya (misalnya semester depan), buat proyek baru.', 'heart']
    ] }
  ];

  function langkah(n, selesai) {
    const L = LANGKAH[n];
    start('langkah' + n, L.slide.map(s => S(s[3] || null, s[0], s[1], s[2])), { akhir: 'Ayo mulai!', selesai });
  }

  function routeKey() {
    if (!Session.user && !location.hash.replace(/^#\/?/, '').split('/')[0]) return 'landing';
    const parts = (location.hash.replace(/^#\/?/, '').split('?')[0] || '').split('/');
    const r = parts[0] || 'home';
    if (r === 'forms' && parts[1]) return 'builder';
    return r;
  }
  function forRoute(auto) {
    const k = routeKey(), fn = TIPS[k];
    if (!fn) { if (!auto) UI.toast('Belum ada tips untuk halaman ini'); return; }
    if (auto && seen(k)) return;
    start(k, fn(), { onEnd: setelah[k] });
  }
  /* Tombol ? mengambang + tur otomatis saat halaman pertama dibuka */
  function pasang() {
    $$('.tour-help').forEach(b => b.remove());
    if (document.body.classList.contains('kiosk') || document.body.classList.contains('respond')) return;
    const k = routeKey();
    if (!TIPS[k]) return;
    const b = document.createElement('button');
    b.className = 'tour-help'; b.title = 'Tips halaman ini'; b.setAttribute('aria-label', 'Tips halaman ini');
    b.innerHTML = I('help');
    b.onclick = () => forRoute(false);
    document.body.appendChild(b);
    if (!localStorage.getItem('skm_tour_mati')) setTimeout(() => { if (routeKey() === k && !$('.overlay')) forRoute(true); }, 900);
  }
  const setelah = {}; // tur lanjutan setelah tur halaman selesai, mis. halaman proyek → tur langkah
  function reset() { Object.keys(localStorage).filter(k => k.indexOf('skm_tour_') === 0).forEach(k => localStorage.removeItem(k)); }
  return { start, stop, langkah, forRoute, pasang, reset, LANGKAH, seen, setelah };
})();
