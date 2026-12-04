/* rpp-launcher.js
 * -----------------------------------------------------------------
 * Membuka RPP Maker sebagai modul PDP TANPA login ulang.
 * Tautan RPP Maker (atribut data-sso="rpp") dicegat: token sesi PDP yang sedang
 * aktif dibawa ke RPP Maker lewat bagian # pada URL (tidak ikut dikirim ke server
 * hosting, dan langsung dihapus dari alamat oleh RPP Maker). RPP Maker lalu
 * memverifikasinya ke E-Rapor lewat Edge Function login-sso.
 *
 * Harus dimuat SETELAH supabase-client.js.
 * -----------------------------------------------------------------
 */
(function () {
  'use strict';
  if (window.__rppLauncher) return;
  window.__rppLauncher = true;

  // pemuka Chrome untuk tautan data-chrome (Alat Bantu Penyusun Soal tidak boleh jalan di dalam PWA)
  if (!window.BukaChrome && !document.getElementById('bukaChromeScript')) {
    var sc = document.createElement('script'); sc.id = 'bukaChromeScript'; sc.src = 'buka-chrome.js'; document.head.appendChild(sc);
  }

  // Alamat RPP Maker di hosting (dengan garis miring di akhir).
  window.RPP_URL = 'https://wima15.github.io/rpp-maker/';
  // Alamat aplikasi Asesmen/Ujian (cbtwima) di hosting, dengan garis miring di akhir. SESUAIKAN.
  window.UJIAN_URL = 'https://smkwima.github.io/cbtwima/';

  document.addEventListener('click', async function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a[data-sso="rpp"], a[data-sso="ujian"]') : null;
    if (!a) return;
    var tujuan = a.getAttribute('data-sso') === 'ujian' ? window.UJIAN_URL : window.RPP_URL;
    var nama = a.getAttribute('data-sso') === 'ujian' ? 'Asesmen' : 'RPP Maker';
    e.preventDefault();
    try {
      // Asesmen bisa dikunci/disembunyikan developer (tabel akses_aplikasi, kode 'asesmen').
      if (a.getAttribute('data-sso') === 'ujian' && window.AksesAplikasi) {
        var ak = await AksesAplikasi.muat();
        var kunci = ak && ak.kunci && ak.kunci.asesmen;
        if (kunci && ak.peran !== 'developer') {
          alert('Asesmen sedang dikunci.\n' + (kunci.keterangan || 'Hubungi admin atau developer.'));
          return;
        }
      }
      var ses = await supabaseClient.auth.getSession();   // token otomatis diperbarui bila hampir habis
      var tk = ses && ses.data && ses.data.session && ses.data.session.access_token;
      if (!tk) throw new Error('no session');
      // 'from' = alamat portal PDP ini, dipakai RPP Maker untuk tombol kembali
      var dari = location.origin + location.pathname.replace(/[^/]*$/, '') + 'portal.html';
      location.href = tujuan + '#sso=' + encodeURIComponent(tk) + '&from=' + encodeURIComponent(dari);
    } catch (err) {
      alert('Sesi PDP sudah berakhir. Silakan masuk lagi ke PDP, lalu buka ' + nama + '.');
    }
  });
})();
