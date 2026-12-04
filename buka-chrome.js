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
 *                jendela PWA, jadi tautan dibuka langsung (jendela baru).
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

  // Lempar ke Chrome (Android: intent://, iOS: googlechromes://). false bila platform tidak mendukung (desktop).
  function luncurkan(url) {
    var abs = mutlak(url);
    if (android) {
      var u = new URL(abs);
      location.href = 'intent://' + u.host + u.pathname + u.search + u.hash +
        '#Intent;scheme=' + u.protocol.replace(':', '') + ';package=com.android.chrome;' +
        'S.browser_fallback_url=' + encodeURIComponent(abs) + ';end';
      return true;
    }
    if (iOS) {
      location.href = abs.replace(/^https:/i, 'googlechromes:').replace(/^http:/i, 'googlechrome:');
      return true;
    }
    return false;
  }

  // Langsung terbuka, tanpa kotak apa pun.
  function buka(url) {
    var abs = mutlak(url);
    if (perluKeluar() && luncurkan(abs)) return;
    window.open(abs, '_blank', 'noopener');
  }

  // Pengaman di halaman alat: terbuka di PWA (HP) tanpa lewat menu -> satu ketuk untuk pindah ke Chrome.
  function jagaHalaman() {
    if (!perluKeluar() || !(android || iOS)) return;
    function pasang() {
      var el = document.createElement('div');
      el.id = 'bukaChromeBox';
      el.style.cssText = 'position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:20px;background:#f1f5f9;font-family:system-ui,sans-serif;';
      el.innerHTML = '<div style="max-width:380px;width:100%;background:#fff;border:1px solid #e2e8f0;border-radius:16px;padding:28px 24px;text-align:center;">' +
        '<div style="font-size:18px;font-weight:700;color:#0f172a;margin-bottom:8px;">Buka di Google Chrome</div>' +
        '<div style="font-size:14px;line-height:1.6;color:#475569;margin-bottom:18px;">Alat ini harus dibuka di Chrome, bukan di dalam aplikasi PDP.</div>' +
        '<button type="button" id="bcGo" style="width:100%;padding:12px;border-radius:10px;border:0;background:#1d4ed8;color:#fff;font:600 15px inherit;cursor:pointer;margin-bottom:8px;">Buka di Chrome</button>' +
        '<a href="portal.html" style="display:block;padding:10px;color:#475569;font-size:13px;text-decoration:none;">Kembali ke Menu Utama</a></div>';
      document.body.appendChild(el);
      document.documentElement.style.visibility = '';
      document.getElementById('bcGo').onclick = function () { luncurkan(location.href.split('#')[0]); };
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
