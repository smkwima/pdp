/* cek-nilai-capaian.js
 * -----------------------------------------------------------------
 * Menu "Cek Nilai & Capaian" (E-Rapor › Panel Guru › Intrakurikuler,
 * letaknya paling bawah). HANYA UNTUK MELIHAT — tidak ada data yang
 * diubah di halaman ini. Guru mapel bisa:
 *   1) Cek Nilai          : nilai tiap TP, rata-rata TP, PTS, PAS, Nilai
 *                           Rapor tersimpan, status tuntas / di bawah KKM /
 *                           belum lengkap — beserta ringkasan kelas.
 *   2) Cek Capaian        : teks Capaian Pembelajaran per siswa persis
 *                           seperti yang tersimpan (dan akan tercetak di
 *                           rapor). Kalau belum tersimpan, ditampilkan
 *                           pratinjau otomatis dari nilai TP.
 *   3) Ketercapaian TP    : rata-rata kelas, persentase siswa tuntas, dan
 *                           daftar siswa yang perlu remedial untuk tiap TP.
 *
 * Aturan yang dipakai SAMA dengan menu Input Nilai Mapel:
 *   - KKM  = KKM buatan guru (pengaturan_penilaian), kalau belum ada pakai
 *            KKM mapel dari admin, kalau belum ada pakai 75.
 *   - TP   = hanya TP berstatus Aktif pada semester berjalan.
 *   - Capaian otomatis: TP baik = nilai tertinggi (seri → urutan paling
 *            awal); TP kurang = SATU TP terendah di bawah KKM (di luar TP
 *            terbaik), hanya muncul bila mode "Capaian baik dan kurang".
 *
 * Dipanggil dari guru.html:
 *   CekNilaiCapaian.render({ content, p, user, tahunAktif, semesterKe,
 *     siswaList, escapeHtml, rapikanDeskripsiTp, gabungTujuanNaratif,
 *     onBukaInput })
 * ----------------------------------------------------------------- */
(function (global) {
  'use strict';

  var STYLE_ID = 'cekNilaiCapaianStyle';

  function pasangStyle() {
    if (document.getElementById(STYLE_ID)) return;
    var st = document.createElement('style');
    st.id = STYLE_ID;
    st.textContent =
      '.cek-tabs{display:flex;gap:6px;flex-wrap:wrap;margin:6px 0 14px;border-bottom:1px solid var(--border);padding-bottom:10px;}' +
      '.cek-tab{border:1px solid var(--border-strong);background:var(--surface);color:var(--ink-soft);border-radius:999px;padding:7px 15px;font-size:12.5px;font-weight:700;cursor:pointer;font-family:var(--font-body);}' +
      '.cek-tab:hover{border-color:var(--primary);color:var(--primary);}' +
      '.cek-tab--aktif{background:var(--primary);border-color:var(--primary);color:#fff;}' +
      '.cek-tab--aktif:hover{color:#fff;}' +
      '.cek-filter{display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-bottom:12px;}' +
      '.cek-filter .field{margin-bottom:0;min-width:170px;flex:1;}' +
      '.cek-filter .field input,.cek-filter .field select{width:100%;}' +
      '.cek-row--remed td{background:var(--danger-tint);}' +
      '.cek-row--remed td.cek-angka-akhir{color:var(--danger);font-weight:800;}' +
      '.cek-angka{text-align:center;white-space:nowrap;font-variant-numeric:tabular-nums;}' +
      '.cek-angka--rendah{color:var(--danger);font-weight:700;}' +
      '.cek-angka--kosong{color:var(--ink-faint);}' +
      '.cek-akhir{font-weight:800;}' +
      '.cek-capaian{font-size:12.5px;line-height:1.55;min-width:300px;max-width:560px;white-space:normal;}' +
      '.cek-capaian--pratinjau{color:var(--ink-soft);font-style:italic;}' +
      '.cek-capaian__meta{font-size:11px;color:var(--ink-faint);margin-top:4px;font-style:normal;}' +
      '.cek-lengkap{font-size:11.5px;color:var(--danger);white-space:normal;min-width:110px;}' +
      '.cek-ok{font-size:11.5px;color:var(--success);}' +
      '.cek-bar{height:8px;border-radius:999px;background:var(--surface-tint-strong);overflow:hidden;min-width:90px;}' +
      '.cek-bar__isi{height:100%;border-radius:999px;background:var(--success);}' +
      '.cek-bar__isi--sedang{background:#d97706;}' +
      '.cek-bar__isi--rendah{background:var(--danger);}' +
      '.cek-remed-nama{font-size:11.5px;color:var(--ink-soft);line-height:1.5;white-space:normal;min-width:180px;}' +
      '.cek-hint{font-size:11.5px;color:var(--ink-soft);margin:2px 0 12px;}';
    document.head.appendChild(st);
  }

  function angkaDb(v) {
    if (v === null || v === undefined || v === '') return null;
    var n = Number(v);
    return isNaN(n) ? null : n;
  }

  function bulat2(n) { return Math.round(n * 100) / 100; }

  function fmt(n) {
    if (n === null || n === undefined) return '—';
    return String(bulat2(n)).replace('.', ',');
  }

  function sanitasiNamaFile(t) { return String(t || '').replace(/[^a-z0-9]/gi, '_'); }

  async function render(ctx) {
    var content = ctx.content;
    var p = ctx.p;
    var esc = ctx.escapeHtml;
    var rapikan = ctx.rapikanDeskripsiTp;
    var gabung = ctx.gabungTujuanNaratif;
    var sb = global.supabaseClient;
    var siswaList = ctx.siswaList || [];
    var siswaIds = siswaList.map(function (s) { return s.id; });
    var semesterKe = ctx.semesterKe;

    pasangStyle();

    // ---------- Ambil data (semuanya hanya BACA) ----------
    var mapelRes = await sb.from('mata_pelajaran').select('kkm').eq('id', p.mapel.id).maybeSingle();
    var kkmMapel = (mapelRes.data && mapelRes.data.kkm !== null && mapelRes.data.kkm !== undefined)
      ? Number(mapelRes.data.kkm) : 75;

    var cfgRes = await sb.from('pengaturan_penilaian')
      .select('kkm, mode_capaian')
      .eq('guru_id', ctx.user.id).eq('mapel_id', p.mapel.id)
      .eq('kelas_id', p.kelas.id).eq('tahun_ajaran_id', ctx.tahunAktif.id)
      .maybeSingle();
    var cfg = cfgRes.data || {};
    // KKM acuan = KKM yang dibuat guru mapel (bukan bawaan admin) bila ada.
    var kkm = (cfg.kkm !== null && cfg.kkm !== undefined) ? Number(cfg.kkm) : kkmMapel;
    var mode = cfg.mode_capaian || 'baik_kurang';

    var tpRes = await sb.from('tujuan_pembelajaran')
      .select('id, kode, deskripsi, urutan, semester')
      .eq('guru_id', ctx.user.id).eq('mapel_id', p.mapel.id)
      .eq('tahun_ajaran_id', ctx.tahunAktif.id)
      .eq('is_aktif', true).eq('semester', semesterKe)
      .order('urutan').order('created_at');
    var tpList = tpRes.data || [];

    var nilaiRes = await sb.from('nilai')
      .select('siswa_id, nilai, nilai_pts, nilai_pas, rata_tp, capaian_pembelajaran')
      .eq('mapel_id', p.mapel.id).eq('tahun_ajaran_id', ctx.tahunAktif.id)
      .eq('jenis', 'rapor').in('siswa_id', siswaIds);
    var nilaiMap = {};
    (nilaiRes.data || []).forEach(function (r) { nilaiMap[r.siswa_id] = r; });

    var nilaiTpRes = await sb.from('nilai_tp')
      .select('siswa_id, tp_id, nilai')
      .eq('guru_id', ctx.user.id).eq('mapel_id', p.mapel.id)
      .eq('kelas_id', p.kelas.id).eq('tahun_ajaran_id', ctx.tahunAktif.id)
      .in('siswa_id', siswaIds);
    var nilaiTpMap = {};
    (nilaiTpRes.data || []).forEach(function (r) {
      nilaiTpMap[r.siswa_id] = nilaiTpMap[r.siswa_id] || {};
      nilaiTpMap[r.siswa_id][r.tp_id] = angkaDb(r.nilai);
    });

    var kendala = [];
    if (nilaiRes.error) kendala.push('tabel <code>nilai</code>');
    if (nilaiTpRes.error) kendala.push('tabel <code>nilai_tp</code>');
    if (cfgRes.error) kendala.push('tabel <code>pengaturan_penilaian</code>');

    function labelTp(i) { return 'TP' + (i + 1); }

    // ---------- Olah data per siswa ----------
    var baris = siswaList.map(function (s, idx) {
      var n = nilaiMap[s.id] || {};
      var tpVals = tpList.map(function (tp) {
        var v = nilaiTpMap[s.id] ? nilaiTpMap[s.id][tp.id] : null;
        return (v === undefined) ? null : v;
      });
      var terisi = [];
      tpVals.forEach(function (v, i) { if (v !== null) terisi.push({ i: i, tp: tpList[i], nilai: v }); });
      var rataHitung = terisi.length
        ? terisi.reduce(function (a, x) { return a + x.nilai; }, 0) / terisi.length : null;
      var rataTp = angkaDb(n.rata_tp);
      if (rataTp === null) rataTp = rataHitung;
      var pts = angkaDb(n.nilai_pts);
      var pas = angkaDb(n.nilai_pas);
      var akhir = angkaDb(n.nilai);

      // TP baik & TP kurang (aturan sama dengan Input Nilai Mapel)
      var baik = null, kurang = null;
      if (terisi.length) {
        var maks = Math.max.apply(null, terisi.map(function (x) { return x.nilai; }));
        baik = terisi.filter(function (x) { return x.nilai === maks; })[0];
        terisi.forEach(function (x) {
          if (x.nilai < kkm && x.tp.id !== baik.tp.id && (kurang === null || x.nilai < kurang.nilai)) kurang = x;
        });
      }
      var otomatis = '';
      if (baik) {
        var bag = ['Menunjukkan penguasaan yang sangat baik dalam ' + rapikan(baik.tp.deskripsi) + '.'];
        if (mode === 'baik_kurang' && kurang) {
          bag.push('Perlu peningkatan pemahaman dalam ' + gabung([rapikan(kurang.tp.deskripsi)]) + '.');
        }
        otomatis = bag.join(' ');
      }

      var belum = [];
      tpVals.forEach(function (v, i) { if (v === null) belum.push(labelTp(i)); });
      if (pts === null) belum.push('PTS');
      if (pas === null) belum.push('PAS');

      var status;
      if (akhir === null) status = 'belum';
      else if (akhir < kkm) status = 'remed';
      else status = 'tuntas';

      var tersimpan = (n.capaian_pembelajaran !== null && n.capaian_pembelajaran !== undefined)
        ? String(n.capaian_pembelajaran).trim() : '';

      return {
        no: idx + 1, s: s, tpVals: tpVals, rataTp: rataTp, pts: pts, pas: pas, akhir: akhir,
        belum: belum, status: status, capaian: tersimpan, otomatis: otomatis,
        baik: baik, kurang: (mode === 'baik_kurang') ? kurang : null
      };
    });

    // ---------- Ringkasan kelas ----------
    var adaNilai = baris.filter(function (b) { return b.akhir !== null; });
    var rataKelas = adaNilai.length
      ? adaNilai.reduce(function (a, b) { return a + b.akhir; }, 0) / adaNilai.length : null;
    var tertinggi = null, terendah = null;
    adaNilai.forEach(function (b) {
      if (tertinggi === null || b.akhir > tertinggi.akhir) tertinggi = b;
      if (terendah === null || b.akhir < terendah.akhir) terendah = b;
    });
    var jmlRemed = baris.filter(function (b) { return b.status === 'remed'; }).length;
    var jmlBelumLengkap = baris.filter(function (b) { return b.belum.length > 0; }).length;
    var jmlCapaian = baris.filter(function (b) { return b.capaian !== ''; }).length;

    // ---------- Ketercapaian per TP ----------
    var perTp = tpList.map(function (tp, i) {
      var vals = [];
      var remed = [];
      baris.forEach(function (b) {
        var v = b.tpVals[i];
        if (v !== null) {
          vals.push(v);
          if (v < kkm) remed.push(b.s.nama);
        }
      });
      var rata = vals.length ? vals.reduce(function (a, x) { return a + x; }, 0) / vals.length : null;
      var tuntas = vals.length - remed.length;
      return {
        label: labelTp(i), tp: tp, n: vals.length, rata: rata, tuntas: tuntas,
        persen: vals.length ? Math.round(tuntas * 100 / vals.length) : null, remed: remed
      };
    });

    // ---------- Tampilan ----------
    var state = { tab: 'nilai', q: '', status: 'semua' };

    function statCard(ikon, label, nilai, sub) {
      return '<div class="stat-card"><div class="stat-card__label"><i data-lucide="' + ikon + '"></i>' + label + '</div>' +
        '<div class="stat-card__value">' + nilai + '</div><div class="stat-card__sub">' + sub + '</div></div>';
    }

    var ringkasanHtml = '<div class="stat-grid">' +
      statCard('sigma', 'Rata-rata Kelas', fmt(rataKelas), adaNilai.length + ' dari ' + baris.length + ' siswa punya Nilai Rapor') +
      statCard('trending-up', 'Tertinggi', tertinggi ? fmt(tertinggi.akhir) : '—', tertinggi ? esc(tertinggi.s.nama) : 'Belum ada nilai') +
      statCard('trending-down', 'Terendah', terendah ? fmt(terendah.akhir) : '—', terendah ? esc(terendah.s.nama) : 'Belum ada nilai') +
      statCard('triangle-alert', 'Di Bawah KKM (' + kkm + ')', jmlRemed, 'siswa perlu remedial / pengayaan') +
      statCard('list-checks', 'Belum Lengkap', jmlBelumLengkap, 'siswa dengan TP / PTS / PAS masih kosong') +
      statCard('file-text', 'Capaian Tersimpan', jmlCapaian + '/' + baris.length, 'siswa sudah punya teks capaian') +
      '</div>';

    var bannerKendala = kendala.length
      ? '<div class="panel-note" style="color:var(--danger);"><strong>Sebagian data gagal dimuat.</strong> Tidak bisa membaca ' + kendala.join(', ') +
        '. Muat ulang halaman, atau pastikan migrasi database sudah dijalankan.</div>' : '';

    var noteTp = tpList.length ? '' :
      '<div class="panel-note" style="color:var(--danger);">Belum ada Tujuan Pembelajaran berstatus <strong>Aktif</strong> untuk Semester ' +
      (semesterKe || '—') + ' di mapel ini, jadi kolom nilai TP dan pratinjau capaian belum bisa ditampilkan.</div>';

    content.innerHTML =
      '<div class="panel-head"><div><div class="panel-head__title">Cek Nilai &amp; Capaian — ' + esc(p.mapel.nama) + '</div>' +
      '<div class="panel-head__desc">Kelas ' + esc(p.kelas.nama) + (semesterKe ? ' · Semester ' + semesterKe : '') +
      ', Tahun Ajaran ' + esc(ctx.tahunAktif.nama) + '. Halaman ini hanya untuk melihat; KKM acuan <strong>' + kkm +
      '</strong>. Untuk mengubah nilai atau teks capaian, buka menu Input Nilai Mapel.</div></div>' +
      '<div class="toolbar" style="margin:0;">' +
      '<button class="btn-small" id="cekBtnInput">✎ Buka Input Nilai</button>' +
      '<button class="btn-small" id="cekBtnMuat">↻ Muat Ulang</button>' +
      '<button class="btn-small btn-small--primary" id="cekBtnExcel">⬇ Unduh Excel</button></div></div>' +
      bannerKendala + ringkasanHtml + noteTp +
      '<div class="cek-tabs" id="cekTabs">' +
      '<button type="button" class="cek-tab cek-tab--aktif" data-tab="nilai">Cek Nilai</button>' +
      '<button type="button" class="cek-tab" data-tab="capaian">Cek Capaian Pembelajaran</button>' +
      '<button type="button" class="cek-tab" data-tab="tp">Ketercapaian per TP</button></div>' +
      '<div class="cek-filter" id="cekFilter">' +
      '<div class="field"><label>Cari nama / NIS</label><input type="search" id="cekQ" placeholder="Ketik nama atau NIS…"></div>' +
      '<div class="field"><label>Tampilkan</label><select id="cekStatus">' +
      '<option value="semua">Semua siswa</option>' +
      '<option value="remed">Hanya di bawah KKM</option>' +
      '<option value="belum">Hanya yang belum lengkap</option>' +
      '<option value="tuntas">Hanya yang tuntas</option>' +
      '</select></div></div>' +
      '<div id="cekBody"></div>';

    if (global.lucide) global.lucide.createIcons();

    function lolos(b) {
      if (state.q) {
        var t = (b.s.nama + ' ' + (b.s.nis || '')).toLowerCase();
        if (t.indexOf(state.q) === -1) return false;
      }
      if (state.status === 'remed') return b.status === 'remed';
      if (state.status === 'belum') return b.belum.length > 0;
      if (state.status === 'tuntas') return b.status === 'tuntas';
      return true;
    }

    function chipStatus(b) {
      if (b.status === 'remed') return '<span class="chip chip--danger">Di bawah KKM</span>';
      if (b.status === 'tuntas') return '<span class="chip chip--aktif">Tuntas</span>';
      return '<span class="chip chip--muted">Belum ada nilai</span>';
    }

    function selAngka(v, rendahJikaKurangKkm, ekstra) {
      if (v === null || v === undefined) return '<td class="cek-angka cek-angka--kosong">—</td>';
      var rendah = rendahJikaKurangKkm && v < kkm;
      return '<td class="cek-angka' + (rendah ? ' cek-angka--rendah' : '') + (ekstra ? ' ' + ekstra : '') + '">' + fmt(v) + '</td>';
    }

    function tabelNilai() {
      var data = baris.filter(lolos);
      if (!data.length) return '<div class="empty-state"><div class="empty-state__desc">Tidak ada siswa yang cocok dengan pencarian / filter.</div></div>';
      var headTp = tpList.map(function (tp, i) {
        return '<th class="col-tp" title="' + esc((tp.kode ? tp.kode + ' — ' : '') + tp.deskripsi) + '">' + labelTp(i) + '</th>';
      }).join('');
      var rows = data.map(function (b) {
        var lengkap = b.belum.length
          ? '<span class="cek-lengkap">Belum: ' + esc(b.belum.join(', ')) + '</span>'
          : '<span class="cek-ok">✓ Lengkap</span>';
        return '<tr class="' + (b.status === 'remed' ? 'cek-row--remed' : '') + '">' +
          '<td>' + b.no + '</td><td>' + esc(b.s.nis || '—') + '</td><td>' + esc(b.s.nama) + '</td>' +
          b.tpVals.map(function (v) { return selAngka(v, true); }).join('') +
          selAngka(b.rataTp, true) + selAngka(b.pts, true) + selAngka(b.pas, true) +
          selAngka(b.akhir, true, 'cek-akhir cek-angka-akhir') +
          '<td>' + chipStatus(b) + '</td><td>' + lengkap + '</td></tr>';
      }).join('');
      return '<div class="cek-hint">Angka merah = di bawah KKM ' + kkm + '. Nilai Rapor yang tampil adalah yang sudah <strong>tersimpan</strong> (klik “Simpan Semua Nilai” di Input Nilai Mapel bila belum).</div>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>No</th><th>NIS</th><th>Nama</th>' + headTp +
        '<th class="col-hitung">Rata TP</th><th class="col-tp">Tengah Smt</th><th class="col-tp">Akhir Smt</th>' +
        '<th class="col-hitung">Nilai Rapor</th><th>Status</th><th>Kelengkapan</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    }

    function tabelCapaian() {
      var data = baris.filter(lolos);
      if (!data.length) return '<div class="empty-state"><div class="empty-state__desc">Tidak ada siswa yang cocok dengan pencarian / filter.</div></div>';
      var rows = data.map(function (b) {
        var teks, kelas = 'cek-capaian', meta = '';
        if (b.capaian) {
          teks = esc(b.capaian);
        } else if (b.otomatis) {
          teks = esc(b.otomatis);
          kelas += ' cek-capaian--pratinjau';
          meta = '<div class="cek-capaian__meta">Pratinjau otomatis — belum tersimpan. Simpan di Input Nilai Mapel agar masuk rapor.</div>';
        } else {
          teks = '<span style="color:var(--ink-faint);">Belum ada capaian (nilai TP belum diisi).</span>';
        }
        var rincian = [];
        if (b.baik) rincian.push('Terbaik: ' + labelTp(b.baik.i) + ' (' + fmt(b.baik.nilai) + ')');
        if (b.kurang) rincian.push('Perlu peningkatan: ' + labelTp(b.kurang.i) + ' (' + fmt(b.kurang.nilai) + ')');
        var chip = b.capaian
          ? '<span class="chip chip--aktif">Tersimpan</span>'
          : (b.otomatis ? '<span class="chip chip--muted">Pratinjau</span>' : '<span class="chip chip--danger">Kosong</span>');
        return '<tr class="' + (b.status === 'remed' ? 'cek-row--remed' : '') + '">' +
          '<td>' + b.no + '</td><td>' + esc(b.s.nama) + '</td>' +
          selAngka(b.akhir, true, 'cek-akhir cek-angka-akhir') +
          '<td><div class="' + kelas + '">' + teks + meta +
          (rincian.length ? '<div class="cek-capaian__meta">' + esc(rincian.join(' · ')) + '</div>' : '') + '</div></td>' +
          '<td>' + chip + '</td></tr>';
      }).join('');
      return '<div class="cek-hint">Mode capaian: <strong>' + (mode === 'terbaik' ? 'hanya capaian terbaik' : 'capaian baik dan kurang') +
        '</strong> (diatur di Input Nilai Mapel › Pembobotan &amp; Capaian).</div>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>No</th><th>Nama</th><th class="col-hitung">Nilai Rapor</th>' +
        '<th>Capaian Pembelajaran</th><th>Status</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    }

    function tabelTp() {
      if (!perTp.length) return '<div class="empty-state"><div class="empty-state__desc">Belum ada TP Aktif untuk semester ini.</div></div>';
      var rows = perTp.map(function (t) {
        var kls = t.persen === null ? '' : (t.persen >= 75 ? '' : (t.persen >= 50 ? ' cek-bar__isi--sedang' : ' cek-bar__isi--rendah'));
        var daftarRemed = t.remed.length
          ? esc(t.remed.slice(0, 6).join(', ')) + (t.remed.length > 6 ? ' <em>+' + (t.remed.length - 6) + ' lainnya</em>' : '')
          : '<span style="color:var(--ink-faint);">—</span>';
        return '<tr><td><strong>' + t.label + '</strong>' + (t.tp.kode ? '<br><span style="font-size:11px;color:var(--ink-faint);">' + esc(t.tp.kode) + '</span>' : '') + '</td>' +
          '<td style="min-width:260px;white-space:normal;">' + esc(t.tp.deskripsi) + '</td>' +
          '<td class="cek-angka">' + t.n + '/' + baris.length + '</td>' +
          '<td class="cek-angka' + (t.rata !== null && t.rata < kkm ? ' cek-angka--rendah' : '') + '">' + fmt(t.rata) + '</td>' +
          '<td style="min-width:130px;">' + (t.persen === null ? '<span class="cek-angka--kosong">—</span>' :
            '<div class="cek-bar"><div class="cek-bar__isi' + kls + '" style="width:' + t.persen + '%;"></div></div>' +
            '<div style="font-size:11px;color:var(--ink-soft);margin-top:3px;">' + t.tuntas + ' dari ' + t.n + ' tuntas (' + t.persen + '%)</div>') + '</td>' +
          '<td><div class="cek-remed-nama">' + daftarRemed + '</div></td></tr>';
      }).join('');
      return '<div class="cek-hint">Dihitung dari nilai TP yang sudah terisi. TP dengan persentase tuntas rendah menandakan materi yang perlu diulang. Pencarian/filter di atas tidak berlaku di tab ini.</div>' +
        '<div class="table-wrap"><table class="data-table"><thead><tr><th>TP</th><th>Tujuan Pembelajaran</th><th>Terisi</th><th class="col-hitung">Rata-rata</th>' +
        '<th>Ketuntasan (KKM ' + kkm + ')</th><th>Perlu Remedial</th></tr></thead><tbody>' + rows + '</tbody></table></div>';
    }

    function gambar() {
      var body = document.getElementById('cekBody');
      if (!body) return;
      body.innerHTML = state.tab === 'nilai' ? tabelNilai() : (state.tab === 'capaian' ? tabelCapaian() : tabelTp());
      var filt = document.getElementById('cekFilter');
      if (filt) filt.style.display = state.tab === 'tp' ? 'none' : '';
      Array.prototype.forEach.call(document.querySelectorAll('#cekTabs .cek-tab'), function (b) {
        b.classList.toggle('cek-tab--aktif', b.getAttribute('data-tab') === state.tab);
      });
    }

    document.getElementById('cekTabs').addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('.cek-tab') : null;
      if (!t) return;
      state.tab = t.getAttribute('data-tab');
      gambar();
    });
    document.getElementById('cekQ').addEventListener('input', function () {
      state.q = this.value.trim().toLowerCase();
      gambar();
    });
    document.getElementById('cekStatus').addEventListener('change', function () {
      state.status = this.value;
      gambar();
    });
    document.getElementById('cekBtnMuat').addEventListener('click', function () { render(ctx); });
    document.getElementById('cekBtnInput').addEventListener('click', function () {
      if (typeof ctx.onBukaInput === 'function') ctx.onBukaInput();
    });

    document.getElementById('cekBtnExcel').addEventListener('click', function () {
      if (!global.XLSX) { alert('Library Excel belum termuat. Muat ulang halaman lalu coba lagi.'); return; }
      var fit = (typeof global.autoFitKolom === 'function') ? global.autoFitKolom : function (w) { return w; };

      var hNilai = ['No', 'NIS', 'Nama'].concat(tpList.map(function (tp, i) { return labelTp(i); }))
        .concat(['Rata TP', 'Tengah Semester', 'Akhir Semester', 'Nilai Rapor', 'Status', 'Belum Lengkap']);
      var rNilai = baris.map(function (b) {
        var o = { 'No': b.no, 'NIS': b.s.nis || '', 'Nama': b.s.nama };
        tpList.forEach(function (tp, i) { o[labelTp(i)] = b.tpVals[i] === null ? '' : b.tpVals[i]; });
        o['Rata TP'] = b.rataTp === null ? '' : bulat2(b.rataTp);
        o['Tengah Semester'] = b.pts === null ? '' : b.pts;
        o['Akhir Semester'] = b.pas === null ? '' : b.pas;
        o['Nilai Rapor'] = b.akhir === null ? '' : b.akhir;
        o['Status'] = b.status === 'remed' ? 'Di bawah KKM' : (b.status === 'tuntas' ? 'Tuntas' : 'Belum ada nilai');
        o['Belum Lengkap'] = b.belum.join(', ');
        return o;
      });
      var rCap = baris.map(function (b) {
        return {
          'No': b.no, 'Nama': b.s.nama, 'Nilai Rapor': b.akhir === null ? '' : b.akhir,
          'Capaian Pembelajaran': b.capaian || b.otomatis || '',
          'Status': b.capaian ? 'Tersimpan' : (b.otomatis ? 'Pratinjau (belum tersimpan)' : 'Kosong')
        };
      });
      var rTp = perTp.map(function (t) {
        return {
          'TP': t.label, 'Kode': t.tp.kode || '', 'Tujuan Pembelajaran': t.tp.deskripsi,
          'Terisi': t.n, 'Rata-rata': t.rata === null ? '' : bulat2(t.rata),
          'Tuntas': t.tuntas, 'Persen Tuntas': t.persen === null ? '' : t.persen,
          'Perlu Remedial': t.remed.join(', ')
        };
      });

      var wb = global.XLSX.utils.book_new();
      global.XLSX.utils.book_append_sheet(wb, fit(global.XLSX.utils.json_to_sheet(rNilai, { header: hNilai })), 'Nilai');
      global.XLSX.utils.book_append_sheet(wb, fit(global.XLSX.utils.json_to_sheet(rCap, { header: ['No', 'Nama', 'Nilai Rapor', 'Capaian Pembelajaran', 'Status'] })), 'Capaian');
      if (rTp.length) {
        global.XLSX.utils.book_append_sheet(wb, fit(global.XLSX.utils.json_to_sheet(rTp, { header: ['TP', 'Kode', 'Tujuan Pembelajaran', 'Terisi', 'Rata-rata', 'Tuntas', 'Persen Tuntas', 'Perlu Remedial'] })), 'Ketercapaian TP');
      }
      var nama = 'cek_nilai_capaian_' + sanitasiNamaFile(p.mapel.nama) + '_' + sanitasiNamaFile(p.kelas.nama) + '.xlsx';
      if (typeof global.unduhXlsxRapi === 'function') global.unduhXlsxRapi(wb, nama);
      else global.XLSX.writeFile(wb, nama);
    });

    gambar();
  }

  global.CekNilaiCapaian = { render: render };
})(window);
