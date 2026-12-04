/* buka-chrome.js
 * -----------------------------------------------------------------
 * Membuka tautan bertanda data-chrome="1" di aplikasi Google Chrome,
 * BUKAN di dalam jendela PWA (aplikasi terpasang) PDP Wima.
 * Dipakai oleh "Alat Bantu Penyusun Soal" (penyusun-soal.html).
 *
 *  - Di PWA / aplikasi terpasang:
 *      Android : intent:// dengan package com.android.chrome (memaksa Chrome).
 *      iOS     : skema googlechromes:// (bila Chrome terpasang).
 *      Desktop : browser tidak mengizinkan situs memaksa membuka Chrome dari
 *                jendela PWA, jadi tampil kotak panduan + tombol "Salin tautan".
 *  - Di browser biasa (bukan PWA): tautan dibuka seperti biasa (tab baru).
 *
 * Dimuat oleh rpp-launcher.js (sehingga ikut ke portal, menu Aplikasi, dan menu bawah)
 * dan langsung oleh penyusun-soal.html (pengaman bila halaman dibuka dari PWA).
 * -----------------------------------------------------------------
 */
(function () {
  'use strict';
  if (window.BukaChrome) return;

  var ua = navigator.userAgent || '';
  var android = /Android/i.test(ua);
  var iOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var dalamApp = /\bwv\b|Electron/i.test(ua); // aplikasi APK (WebView) / Windows (Electron)

  function dalamPwa() {
    try {
      return !!((window.matchMedia && (matchMedia('(display-mode: standalone)').matches ||
        matchMedia('(display-mode: minimal-ui)').matches ||
        matchMedia('(display-mode: window-controls-overlay)').matches)) || navigator.standalone === true);
    } catch (e) { return false; }
  }
  function perluKeluar() { return dalamPwa() || dalamApp; }

  function mutlak(url) { try { return new URL(url, location.href).href; } catch (e) { return String(url || ''); } }

  function salin(teks, tombol) {
    function ok() { if (tombol) { var t = tombol.textContent; tombol.textContent = 'Tautan disalin ✓'; setTimeout(function () { tombol.textContent = t; }, 2200); } }
    function manual() { window.prompt('Salin tautan ini, lalu tempel di Chrome:', teks); }
    try { navigator.clipboard.writeText(teks).then(ok, manual); } catch (e) { manual(); }
  }

  function kotakPanduan(url, wajib) {
    var lama = document.getElementById('bukaChromeBox');
    if (lama) lama.remove();
    var el = document.createElement('div');
    el.id = 'bukaChromeBox';
    el.setAttribute('role', 'alertdialog');
    el.style.cssText = 'position:fixed;inset:0;z-index:2147483646;display:flex;align-items:center;justify-content:center;padding:20px;' +
      'background:' + (wajib ? '#f1f5f9' : 'rgba(15,23,42,.55)') + ';font-family:\'Plus Jakarta Sans\',system-ui,sans-serif;';
    var desktop = !android && !iOS;
    var langkah = desktop
      ? 'Menu <b>⋮</b> di pojok jendela aplikasi ini → pilih <b>Buka di Chrome</b> (jika ada), atau salin tautan di bawah lalu tempel di Google Chrome.'
      : 'Salin tautan di bawah, lalu tempel di Google Chrome. Pastikan Chrome sudah terpasang di perangkat ini.';
    el.innerHTML =
      '<div style="max-width:440px;width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px 24px;text-align:center;box-shadow:0 20px 50px -15px rgba(15,23,42,.35);">' +
      '<div style="width:52px;height:52px;margin:0 auto 14px;border-radius:50%;background:#dbeafe;display:flex;align-items:center;justify-content:center;font-size:24px;">🌐</div>' +
      '<div style="font-size:18px;font-weight:700;color:#0f172a;margin-bottom:8px;">Buka di Google Chrome</div>' +
      '<div style="font-size:14px;line-height:1.6;color:#475569;margin-bottom:16px;">Alat Bantu Penyusun Soal harus dibuka di <b>Chrome</b>, tidak bisa di dalam aplikasi PDP. ' + langkah + '</div>' +
      '<input readonly value="' + url.replace(/"/g, '&quot;') + '" style="width:100%;padding:9px 10px;border:1px solid #cbd5e1;border-radius:8px;font:12.5px ui-monospace,monospace;margin-bottom:12px;color:#334155;" onfocus="this.select()">' +
      '<div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;">' +
      '<button type="button" id="bcSalin" style="padding:10px 16px;border-radius:10px;border:0;background:#1d4ed8;color:#fff;font:600 14px inherit;cursor:pointer;">Salin tautan</button>' +
      ((android || iOS) ? '<button type="button" id="bcCoba" style="padding:10px 16px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#334155;font:600 14px inherit;cursor:pointer;">Coba buka Chrome lagi</button>' : '') +
      '<a href="portal.html" style="padding:10px 16px;border-radius:10px;border:1px solid #cbd5e1;background:#fff;color:#334155;font:600 14px inherit;text-decoration:none;">' + (wajib ? 'Kembali ke Menu Utama' : 'Tutup') + '</a>' +
      '</div></div>';
    document.body.appendChild(el);
    var b = document.getElementById('bcSalin'); if (b) b.onclick = function () { salin(url, b); };
    var c = document.getElementById('bcCoba'); if (c) c.onclick = function () { luncurkan(url, true); };
    if (!wajib) { var a = el.querySelector('a'); a.onclick = function (e) { e.preventDefault(); el.remove(); }; }
  }

  // Coba lempar ke Chrome. Mengembalikan true bila perintah dikirim (Android/iOS), false bila perlu kotak panduan.
  function luncurkan(url, dariKotak) {
    var abs = mutlak(url);
    if (android) {
      var u = new URL(abs);
      var intent = 'intent://' + u.host + u.pathname + u.search + u.hash +
        '#Intent;scheme=' + u.protocol.replace(':', '') + ';package=com.android.chrome;' +
        'S.browser_fallback_url=' + encodeURIComponent(abs) + ';end';
      location.href = intent;
      return true;
    }
    if (iOS) {
      location.href = abs.replace(/^https:/i, 'googlechromes:').replace(/^http:/i, 'googlechrome:');
      return true;
    }
    return false;
  }

  function buka(url) {
    var abs = mutlak(url);
    if (!perluKeluar()) { window.open(abs, '_blank', 'noopener'); return; }
    if (!luncurkan(abs)) kotakPanduan(abs, false);
    else {
      // Jika setelah beberapa detik halaman ini masih tampil (Chrome tidak terpasang / diblokir), beri panduan.
      setTimeout(function () { if (!document.hidden && document.visibilityState === 'visible') kotakPanduan(abs, false); }, 2500);
    }
  }

  // Pengaman di halaman alat: bila terlanjur terbuka di dalam PWA / aplikasi, tutup dengan kotak panduan.
  function jagaHalaman() {
    if (!perluKeluar()) return;
    function pasang() {
      var abs = mutlak(location.href.split('#')[0]);
      kotakPanduan(abs, true);
      var d = document.getElementById('bukaChromeBox');
      if (d) d.style.zIndex = '2147483647';
      document.documentElement.style.visibility = '';
    }
    if (document.body) pasang(); else document.addEventListener('DOMContentLoaded', pasang);
  }

  document.addEventListener('click', function (e) {
    if (e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    var a = e.target && e.target.closest ? e.target.closest('a[data-chrome]') : null;
    if (!a) return;
    if (!perluKeluar()) return; // browser biasa: tautan berjalan normal (target=_blank)
    e.preventDefault();
    buka(a.href);
  });

  window.BukaChrome = { buka: buka, perluKeluar: perluKeluar, jagaHalaman: jagaHalaman };
})();
