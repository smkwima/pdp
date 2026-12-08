/* =========================================================
 * PESAN PRIBADI DARI DEVELOPER (tampil di TENGAH LAYAR)
 * Dimuat otomatis oleh akses-guard.js untuk role guru dan staf. Pesan dikirim developer lewat
 * developer.html -> menu "Pesan ke Guru & Staf" (tabel pesan_developer), bukan lewat obrolan.
 *
 *  - Pesan yang belum dibaca muncul sebagai kotak di tengah layar; kalau ada beberapa, tampil satu per
 *    satu (urut dari yang terlama). Kotak tetap ada sampai tombol "Sudah saya baca" ditekan, jadi pesan
 *    tidak terlewat; kalau halaman ditutup sebelum itu, pesan muncul lagi saat portal dibuka berikutnya.
 *  - Pesan baru muncul langsung (Supabase Realtime) dan dicek tiap 30 detik sebagai cadangan.
 *  - Bila beberapa tab terbuka, menandai dibaca di satu tab menutup kotaknya di tab lain.
 *  - Tidak tampil di mode "Lihat sebagai" (supaya developer tidak menandai pesan guru sebagai terbaca)
 *    dan di dalam iframe.
 *  - Bila migrasi_pesan_developer.sql belum dijalankan, tidak ada yang tampil.
 * Butuh: migrasi_pesan_developer.sql
 * ========================================================= */
(function () {
  'use strict';
  if (window.__pdpPesanDev) return;
  window.__pdpPesanDev = true;
  if (window.self !== window.top) return;

  var JEDA_CEK_MS = 30000;
  var KUNCI_BACA = 'pdp_pesan_dev_baca';

  var uid = null;
  var antrean = [];        // pesan belum dibaca yang menunggu giliran
  var diketahui = {};      // id -> true (sudah masuk antrean / sudah dibaca)
  var sedang = null;       // pesan yang sedang tampil
  var saluran = null, timerCek = null, sedangTandai = false;
  var ov, elDari, elWaktu, elJudul, elIsi, elSisa, elErr, elTombol;
  var fokusAsal = null, overflowAsal = '';

  function siap(fn) { if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }
  function sesiLihatAktif() { return !!(window.PdpLihat && PdpLihat.aktif && PdpLihat.aktif()); }
  function el(tag, kelas, teks) {
    var e = document.createElement(tag);
    if (kelas) e.className = kelas;
    if (teks != null) e.textContent = teks;
    return e;
  }
  function waktuTeks(iso) {
    try {
      return new Date(iso).toLocaleString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
    } catch (e) { return ''; }
  }

  // ---------- tampilan ----------
  var CSS = '' +
    '#pdpm-ov{position:fixed;inset:0;z-index:10000;display:none;align-items:center;justify-content:center;padding:16px;background:rgba(15,23,42,.62);font-family:"Plus Jakarta Sans",system-ui,sans-serif;-webkit-overflow-scrolling:touch}' +
    '#pdpm-ov.buka{display:flex;animation:pdpm-fade .18s ease-out}' +
    '@keyframes pdpm-fade{from{opacity:0}to{opacity:1}}' +
    '@keyframes pdpm-naik{from{opacity:0;transform:translateY(14px) scale(.97)}to{opacity:1;transform:none}}' +
    '.pdpm-box{width:min(480px,100%);max-height:calc(100vh - 32px);display:flex;flex-direction:column;background:#fff;color:#0f172a;border-radius:18px;box-shadow:0 28px 70px rgba(0,0,0,.4);overflow:hidden;animation:pdpm-naik .22s ease-out}' +
    '.pdpm-head{display:flex;align-items:center;gap:12px;padding:16px 18px;background:#0b2b4f;color:#fff}' +
    '.pdpm-ico{flex:none;width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.16);display:flex;align-items:center;justify-content:center}' +
    '.pdpm-ico svg{width:20px;height:20px}' +
    '.pdpm-head__t{flex:1;min-width:0}.pdpm-head__t b{display:block;font-size:15px}.pdpm-head__t small{display:block;font-size:12px;opacity:.82;margin-top:2px}' +
    '.pdpm-sisa{flex:none;font-size:11.5px;font-weight:700;padding:3px 10px;border-radius:999px;background:rgba(255,255,255,.18)}' +
    '.pdpm-body{padding:18px 20px;overflow-y:auto}' +
    '.pdpm-judul{margin:0 0 8px;font-size:17px;font-weight:800;line-height:1.3;overflow-wrap:anywhere}' +
    '.pdpm-isi{font-size:14.5px;line-height:1.6;white-space:pre-wrap;word-wrap:break-word;overflow-wrap:anywhere;color:#1e293b}' +
    '.pdpm-err{display:none;margin:0 20px 10px;font-size:12.5px;line-height:1.5;color:#b91c1c;background:#fef2f2;border:1px solid #fecaca;border-radius:10px;padding:8px 11px}' +
    '.pdpm-err.ada{display:block}' +
    '.pdpm-foot{display:flex;justify-content:flex-end;padding:12px 18px 16px;border-top:1px solid #e2e8f0;background:#f8fafc}' +
    '.pdpm-btn{border:0;border-radius:10px;padding:10px 20px;background:#1d4ed8;color:#fff;font:700 14px "Plus Jakarta Sans",system-ui,sans-serif;cursor:pointer;min-width:150px}' +
    '.pdpm-btn:hover{background:#1e40af}.pdpm-btn:focus-visible{outline:3px solid #93c5fd;outline-offset:2px}.pdpm-btn:disabled{opacity:.6;cursor:default}' +
    '@media(max-width:480px){.pdpm-btn{width:100%}}' +
    '@media(prefers-reduced-motion:reduce){#pdpm-ov.buka,.pdpm-box{animation:none}}';

  function bangun() {
    if (ov) return;
    var st = document.createElement('style');
    st.id = 'pdpm-style';
    st.textContent = CSS;
    document.head.appendChild(st);

    ov = el('div'); ov.id = 'pdpm-ov';
    var box = el('div', 'pdpm-box');
    box.setAttribute('role', 'alertdialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-labelledby', 'pdpm-judul');
    box.setAttribute('aria-describedby', 'pdpm-isi');

    var head = el('div', 'pdpm-head');
    var ico = el('div', 'pdpm-ico');
    ico.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/><path d="M8 9h8M8 13h5"/></svg>';
    var t = el('div', 'pdpm-head__t');
    t.appendChild(el('b', null, 'Pesan dari Developer'));
    elWaktu = el('small');
    t.appendChild(elWaktu);
    elSisa = el('span', 'pdpm-sisa'); elSisa.style.display = 'none';
    head.appendChild(ico); head.appendChild(t); head.appendChild(elSisa);

    var body = el('div', 'pdpm-body');
    elJudul = el('h2', 'pdpm-judul'); elJudul.id = 'pdpm-judul';
    elIsi = el('div', 'pdpm-isi'); elIsi.id = 'pdpm-isi';
    body.appendChild(elJudul); body.appendChild(elIsi);

    elErr = el('div', 'pdpm-err'); elErr.setAttribute('role', 'alert');

    var foot = el('div', 'pdpm-foot');
    elTombol = el('button', 'pdpm-btn', 'Sudah saya baca');
    elTombol.type = 'button';
    elTombol.addEventListener('click', tandaiDibaca);
    foot.appendChild(elTombol);

    box.appendChild(head); box.appendChild(body); box.appendChild(elErr); box.appendChild(foot);
    ov.appendChild(box);
    // Sengaja tidak bisa ditutup dengan klik di luar kotak atau Esc, supaya pesan tidak terlewat.
    ov.addEventListener('keydown', function (e) {
      if (e.key === 'Tab') { e.preventDefault(); elTombol.focus(); } // fokus tetap di tombol
    });
    document.body.appendChild(ov);
  }

  function tampil(p) {
    siap(function () {
      bangun();
      sedang = p;
      elWaktu.textContent = (p.pengirim_nama ? 'Dari ' + p.pengirim_nama + ' · ' : '') + waktuTeks(p.dibuat_pada);
      elJudul.textContent = p.judul || '';
      elJudul.style.display = p.judul ? '' : 'none';
      elIsi.textContent = p.isi || '';
      var lain = antrean.length;
      elSisa.style.display = lain ? '' : 'none';
      elSisa.textContent = '+' + lain + ' lagi';
      elErr.className = 'pdpm-err'; elErr.textContent = '';
      elTombol.disabled = false;
      elTombol.textContent = lain ? 'Sudah saya baca, lanjut' : 'Sudah saya baca';
      if (!ov.classList.contains('buka')) {
        fokusAsal = document.activeElement;
        overflowAsal = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        ov.classList.add('buka');
      }
      try { elTombol.focus(); } catch (e) { /* abaikan */ }
    });
  }

  function tutup() {
    sedang = null;
    if (!ov) return;
    ov.classList.remove('buka');
    document.body.style.overflow = overflowAsal;
    try { if (fokusAsal && fokusAsal.focus) fokusAsal.focus(); } catch (e) { /* abaikan */ }
  }

  function lanjut() {
    var berikut = antrean.shift();
    if (berikut) tampil(berikut); else tutup();
  }

  // ---------- data ----------
  function masuk(p) {
    if (!p || !p.id || diketahui[p.id]) return;
    diketahui[p.id] = true;
    if (!sedang) tampil(p);
    else {
      antrean.push(p);
      antrean.sort(function (a, b) { return new Date(a.dibuat_pada) - new Date(b.dibuat_pada); });
      elSisa.style.display = '';
      elSisa.textContent = '+' + antrean.length + ' lagi';
      elTombol.textContent = 'Sudah saya baca, lanjut';
    }
  }

  async function cek() {
    if (!uid || document.hidden) return;
    try {
      var r = await supabaseClient.from('pesan_developer')
        .select('id, pengirim_nama, judul, isi, dibuat_pada')
        .eq('penerima_id', uid).is('dibaca_pada', null)
        .order('dibuat_pada', { ascending: true }).limit(30);
      if (r.error || !r.data) return; // tabel belum ada / gagal baca: diam saja
      r.data.forEach(masuk);
    } catch (e) { /* abaikan */ }
  }

  async function tandaiDibaca() {
    if (!sedang || sedangTandai) return;
    sedangTandai = true;
    elTombol.disabled = true;
    var id = sedang.id;
    try {
      var r = await supabaseClient.rpc('pesan_dev_tandai_dibaca', { p_id: id });
      if (r.error) throw r.error;
      try { localStorage.setItem(KUNCI_BACA, id + ':' + Date.now()); } catch (e) { /* abaikan */ }
      lanjut();
    } catch (e) {
      elErr.textContent = 'Belum bisa menandai dibaca. Periksa koneksi internet lalu coba lagi.';
      elErr.className = 'pdpm-err ada';
      elTombol.disabled = false;
    } finally {
      sedangTandai = false;
    }
  }

  // Tab lain menandai sebuah pesan dibaca: buang dari antrean / tutup kotaknya di sini.
  window.addEventListener('storage', function (e) {
    if (e.key !== KUNCI_BACA || !e.newValue) return;
    var id = String(e.newValue).split(':')[0];
    diketahui[id] = true;
    antrean = antrean.filter(function (p) { return p.id !== id; });
    if (sedang && sedang.id === id) lanjut();
    else if (sedang) {
      elSisa.style.display = antrean.length ? '' : 'none';
      elSisa.textContent = '+' + antrean.length + ' lagi';
      elTombol.textContent = antrean.length ? 'Sudah saya baca, lanjut' : 'Sudah saya baca';
    }
  });

  function langgananRealtime() {
    try {
      saluran = supabaseClient.channel('pesan-dev-' + uid)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pesan_developer', filter: 'penerima_id=eq.' + uid },
          function (payload) { if (payload && payload.new && !payload.new.dibaca_pada) masuk(payload.new); })
        .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'pesan_developer' },
          function (payload) {
            // Developer menghapus pesan: buang dari layar bila belum dibaca.
            var id = payload && payload.old && payload.old.id;
            if (!id) return;
            antrean = antrean.filter(function (p) { return p.id !== id; });
            if (sedang && sedang.id === id) lanjut();
          })
        .subscribe();
    } catch (e) { /* cadangan: pengecekan berkala */ }
  }

  async function mulai() {
    if (sesiLihatAktif()) return;
    try {
      var ses = await supabaseClient.auth.getSession();
      var user = ses && ses.data && ses.data.session && ses.data.session.user;
      if (!user) return;
      uid = user.id;
    } catch (e) { return; }
    await cek();
    langgananRealtime();
    timerCek = setInterval(cek, JEDA_CEK_MS);
    document.addEventListener('visibilitychange', function () { if (!document.hidden) cek(); });
  }

  if (typeof supabaseClient === 'undefined') return;
  mulai();
})();
