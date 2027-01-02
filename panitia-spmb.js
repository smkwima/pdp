/* panitia-spmb.js
 * Kartu "Pendaftar SPMB" di dashboard GURU yang ditugasi sebagai Panitia SPMB
 * (menu Guru & Penugasan > Panitia SPMB, tabel panitia_spmb).
 *
 * Isinya sama dengan kartu di dashboard Kepala Sekolah: jumlah pendaftar, terverifikasi,
 * dan yang belum diverifikasi. Hanya angka; tidak ada data pribadi calon siswa.
 *
 * Alur: PDP mengirim token sesinya ke Edge Function login-sso-pdp (project SPMB, as:"panitia")
 * -> mendapat tiket bertanda tangan -> memanggil fungsi spmb_sso_count.
 *
 * Dipakai portal.html:  PanitiaSpmb.pasang(ta, uid)  setelah panel guru digambar.
 * Posisi: di bawah "Guru & Staf Tidak Hadir Hari Ini", di atas "Modul Aplikasi"
 * (wadah #psWadah + judul #secPs di portal.html).
 * "Lihat detail" memakai tautan data-sso="spmb" (pemilih peran SPMB di spmb-launcher.js).
 */
(function () {
  if (window.PanitiaSpmb) return;

  var SPMB_API = 'https://xrvkhamqarbtxismmxrs.supabase.co';
  var SPMB_KEY = 'sb_publishable_LRFBHokFnNO4SDSpqqywuw_oKyCwOao';

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function pasangGaya() {
    if (document.getElementById('psStyle')) return;
    var st = document.createElement('style');
    st.id = 'psStyle';
    st.textContent =
      '.ps-n{font-size:30px;font-weight:800;line-height:1.1;letter-spacing:-.02em;}' +
      '.ps-n small{font-size:14px;font-weight:700;color:var(--ink-soft,#64748b);margin-left:3px;}' +
      '.ps-s{font-size:13px;color:var(--ink-soft,#64748b);line-height:1.5;margin-top:6px;}' +
      '.ps-badge{display:inline-block;margin-top:8px;font-size:12px;font-weight:700;padding:2px 9px;border-radius:999px;background:#fef3c7;color:#92400e;}' +
      '.ps-badge--ok{background:#dcfce7;color:#166534;}' +
      '.ps-detail{display:inline-block;margin-top:10px;font-size:13px;font-weight:700;color:var(--primary,#2563eb);text-decoration:none;cursor:pointer;}';
    document.head.appendChild(st);
  }

  async function panggil(jalur, badan) {
    var r = await fetch(SPMB_API + jalur, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'apikey': SPMB_KEY, 'Authorization': 'Bearer ' + SPMB_KEY },
      body: JSON.stringify(badan)
    });
    var j = null;
    try { j = await r.json(); } catch (e) { /* bukan JSON */ }
    if (!r.ok) throw new Error((j && (j.error || j.message)) || ('HTTP ' + r.status));
    return j;
  }

  async function ambilRingkasan() {
    var ses = await supabaseClient.auth.getSession();
    var tk = ses && ses.data && ses.data.session && ses.data.session.access_token;
    if (!tk) throw new Error('sesi berakhir');
    var tiket = await panggil('/functions/v1/login-sso-pdp', { token: tk, as: 'panitia' });
    if (!tiket || !tiket.token) throw new Error((tiket && tiket.error) || 'tiket tidak ada');
    return await panggil('/rest/v1/rpc/spmb_sso_count', { p_pass: tiket.token });
  }

  // Apakah guru ini panitia SPMB pada tahun ajaran aktif?
  async function adalahPanitia(ta, uid) {
    if (!ta || !uid) return false;
    try {
      var r = await supabaseClient.from('panitia_spmb').select('id').eq('guru_id', uid).eq('tahun_ajaran_id', ta.id).limit(1);
      return !r.error && !!(r.data && r.data.length);
    } catch (e) { return false; }
  }

  // Belum ada tabel / baris pengaturan, atau gagal dibaca: kartu tetap tampil seperti biasa.
  async function kartuDinyalakan() {
    try {
      var r = await supabaseClient.from('pengaturan_dashboard').select('tampil').eq('kunci', 'kartu_spmb').maybeSingle();
      return !(r.data && r.data.tampil === false);
    } catch (e) { return true; }
  }

  function isi(el, s) {
    var jml = Number(s.jumlah) || 0, ok = Number(s.terverifikasi) || 0, pend = Number(s.pending) || 0;
    el.innerHTML =
      '<div class="ps-n">' + jml + '<small>pendaftar</small></div>' +
      '<div class="ps-s">SPMB tahun ajaran ' + esc(s.year || '') + ': ' + ok + ' terverifikasi.' +
      (pend > 0 ? '<br><span class="ps-badge">' + pend + ' belum diverifikasi</span>'
                : (jml > 0 ? '<br><span class="ps-badge ps-badge--ok">Semua sudah diverifikasi</span>' : '')) + '</div>' +
      '<a href="#" data-sso="spmb" class="ps-detail">Lihat detail →</a>';
  }

  async function pasang(ta, uid) {
    var wadah = document.getElementById('psWadah'), judul = document.getElementById('secPs');
    if (!wadah) return;
    if (!(await adalahPanitia(ta, uid))) return;
    if (!(await kartuDinyalakan())) return; // dimatikan admin di Pengaturan Sekolah > Kartu Dashboard
    if (document.getElementById('psPanel')) return;
    pasangGaya();
    if (judul) judul.style.display = '';
    var div = document.createElement('div');
    div.className = 'pt-panel';
    div.id = 'psPanel';
    div.innerHTML = '<h3 class="pt-panel__h"><i data-lucide="user-plus"></i>Pendaftar SPMB <span class="pt-tag" style="margin-left:6px;">Panitia</span></h3>' +
      '<div id="psIsi"><div class="ps-n">…</div><div class="ps-s">Memuat…</div></div>';
    wadah.appendChild(div);
    if (window.lucide) lucide.createIcons();
    var isiEl = document.getElementById('psIsi');
    try {
      isi(isiEl, await ambilRingkasan());
    } catch (e) {
      isiEl.innerHTML = '<div class="ps-n">—</div><div class="ps-s">Data belum bisa dimuat (' + esc(e && e.message) + ').</div>' +
        '<a href="#" data-sso="spmb" class="ps-detail">Buka SPMB →</a>';
    }
  }

  window.PanitiaSpmb = { pasang: pasang };
})();
