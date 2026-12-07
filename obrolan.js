/* =========================================================
 * OBROLAN KOORDINASI (floating)
 * Letak: di atas lonceng pengingat guru (pengingat-guru.js, pojok kanan bawah) supaya tidak menutupinya.
 * Dimuat otomatis oleh akses-guard.js untuk role guru, kepsek, staf, pengawas, dan developer
 * (admin & siswa tidak). Satu ruang bersama; di bagian atas ada daftar siapa yang online.
 *
 *  - Pesan baru muncul langsung (Supabase Realtime saat panel dibuka) dan dicek tiap 20 detik
 *    sebagai cadangan, sehingga tanda pesan belum dibaca di tombol tetap muncul saat panel tertutup.
 *  - Keadaan buka/tutup diingat selama sesi, jadi panel tetap terbuka saat pindah aplikasi.
 *  - Tidak tampil di mode "Lihat sebagai" dan di dalam iframe.
 *  - Bila migrasi_obrolan.sql belum dijalankan, tombol tidak muncul sama sekali.
 * Butuh: migrasi_obrolan.sql
 * ========================================================= */
(function () {
  'use strict';
  if (window.__pdpObrolan) return;
  window.__pdpObrolan = true;
  if (window.self !== window.top) return;

  var PERAN_LABEL = { guru: 'Guru', kepsek: 'Kepala Sekolah', staf: 'Staf', pengawas: 'Pengawas', developer: 'Developer' };
  var MAKS_PESAN = 200;
  var JEDA_CEK_MS = 20000;
  var JEDA_ONLINE_MS = 30000;
  var KUNCI_BUKA = 'pdp_obrolan_buka';

  var uid = null, peranSaya = window.__pdpPeran || null;
  var pesan = [], ada = {}, lastId = 0, baca = 0;
  var terbuka = false, saluran = null, timerCek = null, timerOnline = null, sedangKirim = false;
  var onlineDaftar = [];
  var fab, panel, elBadge, elList, elOnline, elErr, elInput, elKirim;

  function siap(fn) { if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }
  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }
  function jam(iso) { var d = new Date(iso); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
  function hariLabel(iso) {
    var d = new Date(iso), n = new Date();
    if (d.toDateString() === n.toDateString()) return 'Hari ini';
    var k = new Date(n.getTime() - 86400000);
    if (d.toDateString() === k.toDateString()) return 'Kemarin';
    return d.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long' });
  }
  function sesiLihatAktif() { return !!(window.PdpLihat && PdpLihat.aktif && PdpLihat.aktif()); }

  // ---------- tampilan ----------
  var CSS = '' +
    '#pdpc-fab{position:fixed;right:16px;bottom:72px;z-index:9000;width:54px;height:54px;border:0;border-radius:50%;background:#1d4ed8;color:#fff;cursor:pointer;box-shadow:0 8px 24px rgba(15,23,42,.32);display:flex;align-items:center;justify-content:center;padding:0;font-family:inherit}' +
    '#pdpc-fab:hover{background:#1e40af}#pdpc-fab:focus-visible{outline:3px solid #93c5fd;outline-offset:2px}' +
    '#pdpc-fab svg{width:26px;height:26px}' +
    '.pdpc-badge{position:absolute;top:-4px;right:-4px;min-width:20px;height:20px;padding:0 5px;border-radius:999px;background:#dc2626;color:#fff;font:700 11px/20px "Plus Jakarta Sans",system-ui,sans-serif;text-align:center;border:2px solid #fff;box-sizing:border-box}' +
    '#pdpc-panel{position:fixed;right:16px;bottom:138px;z-index:9000;width:370px;max-width:calc(100vw - 16px);height:min(560px,calc(100vh - 160px));display:none;flex-direction:column;background:#fff;border:1px solid #e2e8f0;border-radius:16px;box-shadow:0 18px 50px rgba(15,23,42,.28);overflow:hidden;font-family:"Plus Jakarta Sans",system-ui,sans-serif;color:#0f172a}' +
    '#pdpc-panel.buka{display:flex}' +
    '.pdpc-head{display:flex;align-items:center;gap:10px;padding:12px 14px;background:#0b2b4f;color:#fff}' +
    '.pdpc-head__t{flex:1;min-width:0}.pdpc-head__t b{display:block;font-size:14px}.pdpc-head__t small{display:block;font-size:11.5px;opacity:.8;margin-top:1px}' +
    '.pdpc-x{border:0;background:rgba(255,255,255,.14);color:#fff;width:30px;height:30px;border-radius:8px;cursor:pointer;font-size:18px;line-height:1;font-family:inherit}' +
    '.pdpc-x:hover{background:rgba(255,255,255,.26)}' +
    '.pdpc-online{padding:8px 12px;border-bottom:1px solid #e2e8f0;background:#f8fafc;max-height:92px;overflow-y:auto;display:flex;flex-wrap:wrap;gap:6px}' +
    '.pdpc-chip{display:inline-flex;align-items:center;gap:6px;padding:3px 9px;border-radius:999px;background:#fff;border:1px solid #e2e8f0;font-size:12px;color:#334155;max-width:100%}' +
    '.pdpc-chip i{width:8px;height:8px;border-radius:50%;background:#16a34a;flex:none}' +
    '.pdpc-chip span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
    '.pdpc-chip em{font-style:normal;color:#64748b;font-size:11px}' +
    '.pdpc-kosong{font-size:12px;color:#64748b}' +
    '.pdpc-list{flex:1;overflow-y:auto;padding:12px;background:#f1f5f9;-webkit-overflow-scrolling:touch}' +
    '.pdpc-hari{text-align:center;margin:10px 0 8px}.pdpc-hari span{display:inline-block;padding:2px 10px;border-radius:999px;background:#e2e8f0;color:#475569;font-size:11px;font-weight:600}' +
    '.pdpc-msg{display:flex;flex-direction:column;align-items:flex-start;margin-bottom:8px;max-width:100%}' +
    '.pdpc-msg.saya{align-items:flex-end}' +
    '.pdpc-nama{font-size:11.5px;font-weight:700;color:#334155;margin:0 4px 2px}.pdpc-nama em{font-style:normal;font-weight:500;color:#64748b}' +
    '.pdpc-bub{max-width:88%;padding:8px 11px;border-radius:14px;background:#fff;border:1px solid #e2e8f0;font-size:13.5px;line-height:1.45;white-space:pre-wrap;word-wrap:break-word;overflow-wrap:anywhere}' +
    '.pdpc-msg.saya .pdpc-bub{background:#1d4ed8;border-color:#1d4ed8;color:#fff}' +
    '.pdpc-bub a{color:inherit;text-decoration:underline}' +
    '.pdpc-meta{font-size:10.5px;color:#64748b;margin:2px 4px 0;display:flex;gap:8px;align-items:center}' +
    '.pdpc-del{border:0;background:none;padding:0;color:#94a3b8;font:inherit;font-size:10.5px;cursor:pointer;text-decoration:underline}.pdpc-del:hover{color:#b91c1c}' +
    '.pdpc-kosong-besar{text-align:center;color:#64748b;font-size:13px;margin-top:40px;padding:0 20px;line-height:1.5}' +
    '.pdpc-err{padding:0 12px;font-size:12px;color:#b91c1c;min-height:0;background:#fff}.pdpc-err:not(:empty){padding:6px 12px 0}' +
    '.pdpc-form{display:flex;gap:8px;align-items:flex-end;padding:10px 12px;background:#fff;border-top:1px solid #e2e8f0}' +
    '.pdpc-form textarea{flex:1;resize:none;max-height:110px;min-height:38px;padding:9px 11px;border:1px solid #cbd5e1;border-radius:10px;font:inherit;font-size:13.5px;line-height:1.35;box-sizing:border-box}' +
    '.pdpc-form textarea:focus{outline:2px solid #93c5fd;border-color:#60a5fa}' +
    '.pdpc-kirim{border:0;border-radius:10px;background:#1d4ed8;color:#fff;font:700 13px inherit;font-family:inherit;padding:0 14px;height:38px;cursor:pointer}' +
    '.pdpc-kirim:disabled{opacity:.55;cursor:default}' +
    '@media (max-width:860px){#pdpc-fab{bottom:calc(128px + env(safe-area-inset-bottom,0px));right:12px;width:50px;height:50px}' +
    '#pdpc-panel{right:8px;left:8px;width:auto;max-width:none;bottom:calc(190px + env(safe-area-inset-bottom,0px));height:min(500px,calc(100vh - 230px))}}' +
    '@media print{#pdpc-fab,#pdpc-panel{display:none!important}}';

  function bangunUi() {
    var st = document.createElement('style');
    st.textContent = CSS;
    document.head.appendChild(st);

    fab = el('button');
    fab.id = 'pdpc-fab';
    fab.type = 'button';
    fab.setAttribute('aria-label', 'Buka obrolan koordinasi');
    fab.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>';
    elBadge = el('span', 'pdpc-badge');
    elBadge.style.display = 'none';
    fab.appendChild(elBadge);
    fab.addEventListener('click', function () { aturBuka(!terbuka); });

    panel = el('section');
    panel.id = 'pdpc-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', 'Obrolan koordinasi');

    var head = el('div', 'pdpc-head');
    var t = el('div', 'pdpc-head__t');
    t.appendChild(el('b', null, 'Obrolan Koordinasi'));
    t.appendChild(el('small', null, 'Guru · Kepala Sekolah · Staf · Pengawas'));
    var x = el('button', 'pdpc-x', '×');
    x.type = 'button';
    x.setAttribute('aria-label', 'Tutup obrolan');
    x.addEventListener('click', function () { aturBuka(false); });
    head.appendChild(t); head.appendChild(x);

    elOnline = el('div', 'pdpc-online');
    elList = el('div', 'pdpc-list');
    elErr = el('div', 'pdpc-err');
    elErr.setAttribute('role', 'alert');

    var form = el('div', 'pdpc-form');
    elInput = el('textarea');
    elInput.rows = 1;
    elInput.maxLength = 1000;
    elInput.placeholder = 'Tulis pesan… (Enter kirim, Shift+Enter baris baru)';
    elInput.setAttribute('aria-label', 'Tulis pesan');
    elInput.addEventListener('input', function () {
      elInput.style.height = 'auto';
      elInput.style.height = Math.min(elInput.scrollHeight, 110) + 'px';
    });
    elInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); kirim(); }
    });
    elKirim = el('button', 'pdpc-kirim', 'Kirim');
    elKirim.type = 'button';
    elKirim.addEventListener('click', kirim);
    form.appendChild(elInput); form.appendChild(elKirim);

    panel.appendChild(head); panel.appendChild(elOnline); panel.appendChild(elList); panel.appendChild(elErr); panel.appendChild(form);
    panel.addEventListener('keydown', function (e) { if (e.key === 'Escape') aturBuka(false); });

    document.body.appendChild(panel);
    document.body.appendChild(fab);
  }

  function gambarOnline() {
    elOnline.textContent = '';
    if (!onlineDaftar.length) { elOnline.appendChild(el('span', 'pdpc-kosong', 'Memeriksa siapa yang online…')); return; }
    onlineDaftar.forEach(function (o) {
      var c = el('span', 'pdpc-chip');
      c.appendChild(el('i'));
      c.appendChild(el('span', null, o.id === uid ? o.nama + ' (Anda)' : o.nama));
      c.appendChild(el('em', null, PERAN_LABEL[o.peran] || o.peran));
      elOnline.appendChild(c);
    });
  }

  function isiPesan(teks) {
    var f = document.createDocumentFragment(), re = /(https?:\/\/[^\s<]+)/g, i = 0, m;
    while ((m = re.exec(teks))) {
      if (m.index > i) f.appendChild(document.createTextNode(teks.slice(i, m.index)));
      var a = el('a', null, m[1]);
      a.href = m[1]; a.target = '_blank'; a.rel = 'noopener noreferrer';
      f.appendChild(a);
      i = m.index + m[1].length;
    }
    if (i < teks.length) f.appendChild(document.createTextNode(teks.slice(i)));
    return f;
  }

  function gambarPesan() {
    var dekat = elList.scrollHeight - elList.scrollTop - elList.clientHeight < 80;
    elList.textContent = '';
    if (!pesan.length) {
      elList.appendChild(el('div', 'pdpc-kosong-besar', 'Belum ada pesan. Tulis pesan pertama untuk berkoordinasi dengan rekan yang sedang online.'));
      return;
    }
    var hariTerakhir = '';
    pesan.forEach(function (p) {
      var h = hariLabel(p.dibuat_pada);
      if (h !== hariTerakhir) {
        hariTerakhir = h;
        var sp = el('div', 'pdpc-hari'); sp.appendChild(el('span', null, h)); elList.appendChild(sp);
      }
      var saya = p.user_id === uid;
      var w = el('div', 'pdpc-msg' + (saya ? ' saya' : ''));
      if (!saya) {
        var n = el('div', 'pdpc-nama', p.nama + ' ');
        n.appendChild(el('em', null, '· ' + (PERAN_LABEL[p.peran] || p.peran)));
        w.appendChild(n);
      }
      var b = el('div', 'pdpc-bub'); b.appendChild(isiPesan(p.isi)); w.appendChild(b);
      var meta = el('div', 'pdpc-meta', jam(p.dibuat_pada));
      if (saya || peranSaya === 'developer') {
        var d = el('button', 'pdpc-del', 'hapus');
        d.type = 'button';
        d.addEventListener('click', function () { hapus(p.id); });
        meta.appendChild(d);
      }
      w.appendChild(meta);
      elList.appendChild(w);
    });
    if (dekat || !terbuka) elList.scrollTop = elList.scrollHeight;
  }

  function perbaruiBadge() {
    var n = 0;
    pesan.forEach(function (p) { if (p.id > baca && p.user_id !== uid) n++; });
    elBadge.textContent = n > 9 ? '9+' : String(n);
    elBadge.style.display = n ? 'block' : 'none';
    fab.setAttribute('aria-label', n ? 'Buka obrolan koordinasi, ' + n + ' pesan belum dibaca' : 'Buka obrolan koordinasi');
  }
  function tandaiDibaca() {
    if (!terbuka || document.hidden || !lastId) return;
    baca = lastId;
    try { localStorage.setItem('pdp_obrolan_baca_' + uid, String(baca)); } catch (e) { /* abaikan */ }
    perbaruiBadge();
  }

  // ---------- data ----------
  function tambah(baris) {
    var berubah = false;
    baris.forEach(function (r) {
      if (!r || ada[r.id]) return;
      ada[r.id] = 1; pesan.push(r); berubah = true;
      if (r.id > lastId) lastId = r.id;
    });
    if (!berubah) return;
    pesan.sort(function (a, b) { return a.id - b.id; });
    while (pesan.length > MAKS_PESAN) { delete ada[pesan.shift().id]; }
    gambarPesan();
    perbaruiBadge();
    tandaiDibaca();
  }
  function buang(id) {
    if (!ada[id]) return;
    delete ada[id];
    pesan = pesan.filter(function (p) { return p.id !== id; });
    gambarPesan();
    perbaruiBadge();
  }

  var KOLOM = 'id, dibuat_pada, user_id, nama, peran, isi';
  async function ambilAwal() {
    var r = await supabaseClient.from('obrolan_pesan').select(KOLOM).order('id', { ascending: false }).limit(60);
    if (r.error) return false;
    tambah((r.data || []).slice().reverse());
    return true;
  }
  var sedangCek = false;
  async function ambilBaru() {
    if (sedangCek) return;
    sedangCek = true;
    try {
      var r = await supabaseClient.from('obrolan_pesan').select(KOLOM).gt('id', lastId).order('id', { ascending: true }).limit(100);
      if (!r.error && r.data && r.data.length) tambah(r.data);
    } catch (e) { /* abaikan, dicoba lagi nanti */ } finally { sedangCek = false; }
  }
  async function muatOnline() {
    try {
      var r = await supabaseClient.rpc('obrolan_online');
      if (!r.error && r.data) { onlineDaftar = r.data; gambarOnline(); }
    } catch (e) { /* abaikan */ }
  }

  async function kirim() {
    var teks = elInput.value.trim();
    if (!teks || sedangKirim) return;
    if (navigator.onLine === false) { elErr.textContent = 'Tidak ada koneksi internet.'; return; }
    sedangKirim = true; elKirim.disabled = true; elErr.textContent = '';
    try {
      var r = await supabaseClient.rpc('obrolan_kirim', { p_isi: teks });
      if (r.error) { elErr.textContent = 'Gagal mengirim: ' + r.error.message; }
      else { elInput.value = ''; elInput.style.height = 'auto'; await ambilBaru(); elList.scrollTop = elList.scrollHeight; }
    } catch (e) { elErr.textContent = 'Gagal mengirim. Coba lagi.'; }
    sedangKirim = false; elKirim.disabled = false; elInput.focus();
  }
  async function hapus(id) {
    if (!confirm('Hapus pesan ini untuk semua orang?')) return;
    var r = await supabaseClient.rpc('obrolan_hapus', { p_id: id });
    if (r.error) { elErr.textContent = 'Gagal menghapus: ' + r.error.message; return; }
    buang(id);
  }

  // ---------- buka / tutup, realtime ----------
  function sambung() {
    if (saluran) return;
    try {
      saluran = supabaseClient.channel('obrolan-pdp-' + uid)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'obrolan_pesan' }, function (p) { tambah([p.new]); })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'obrolan_pesan' }, function (p) { if (p.old && p.old.id) buang(p.old.id); })
        .subscribe();
    } catch (e) { saluran = null; }
  }
  function putus() {
    if (!saluran) return;
    try { supabaseClient.removeChannel(saluran); } catch (e) { /* abaikan */ }
    saluran = null;
  }

  function aturBuka(buka) {
    terbuka = !!buka;
    panel.classList.toggle('buka', terbuka);
    try { sessionStorage.setItem(KUNCI_BUKA, terbuka ? '1' : '0'); } catch (e) { /* abaikan */ }
    clearInterval(timerOnline);
    if (terbuka) {
      sambung();
      gambarOnline();
      muatOnline();
      timerOnline = setInterval(function () { if (!document.hidden) muatOnline(); }, JEDA_ONLINE_MS);
      ambilBaru();
      elList.scrollTop = elList.scrollHeight;
      tandaiDibaca();
      if (window.matchMedia && !matchMedia('(max-width:860px)').matches) elInput.focus();
    } else {
      putus();
      fab.focus();
    }
  }

  async function mulai() {
    if (sesiLihatAktif()) return;
    var ses;
    try { ses = await supabaseClient.auth.getSession(); } catch (e) { return; }
    var user = ses && ses.data && ses.data.session && ses.data.session.user;
    if (!user) return;
    uid = user.id;
    try { baca = Number(localStorage.getItem('pdp_obrolan_baca_' + uid) || 0) || 0; } catch (e) { baca = 0; }

    var oke = await new Promise(function (res) { siap(function () { bangunUi(); res(true); }); });
    if (!oke) return;
    // Tabel belum ada / tidak boleh dibaca -> sembunyikan tombol.
    var ada1 = await ambilAwal();
    if (!ada1) { fab.remove(); panel.remove(); return; }
    // Pertama kali (belum pernah membuka): jangan tampilkan seluruh riwayat sebagai "belum dibaca".
    try {
      if (localStorage.getItem('pdp_obrolan_baca_' + uid) == null) { baca = lastId; localStorage.setItem('pdp_obrolan_baca_' + uid, String(baca)); perbaruiBadge(); }
    } catch (e) { /* abaikan */ }
    gambarPesan();
    perbaruiBadge();

    timerCek = setInterval(function () { if (!document.hidden) ambilBaru(); }, JEDA_CEK_MS);
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) return;
      ambilBaru();
      tandaiDibaca();
    });
    var buka = false;
    try { buka = sessionStorage.getItem(KUNCI_BUKA) === '1'; } catch (e) { /* abaikan */ }
    if (buka) aturBuka(true);
  }

  mulai();
})();
