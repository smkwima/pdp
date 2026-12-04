# Alat Bantu Penyusun Soal

Aplikasi pembuat soal format CBT (Gemini) yang menjadi bagian PDP.

## Berkas
- `penyusun-soal.html` : aplikasinya (mandiri; API key Gemini disimpan di browser pengguna).
- `buka-chrome.js` : memaksa tautan aplikasi ini dibuka di Google Chrome, bukan di PWA.
- `migrasi_soalbantu_akses.sql` : mendaftarkan kode `soalbantu` ke tabel `akses_aplikasi`.
- Diubah: `akses-guard.js`, `app-switcher.js`, `bottomnav.js`, `portal.html`, `rpp-launcher.js`, `sw.js`.

## Langkah
1. Unggah semua berkas di atas (dan berkas yang diubah) ke hosting.
2. Jalankan `migrasi_soalbantu_akses.sql` di Supabase -> SQL Editor.
3. Muat ulang PDP (tutup lalu buka PWA agar service worker baru aktif).

## Muncul untuk siapa
Guru dan Admin (menu Aplikasi, Menu Utama, dan "Semua Aplikasi" di HP). Tidak untuk staf, kepala sekolah, pengawas.

## Developer: sembunyikan / tampilkan
developer.html -> Akses Aplikasi -> "Alat Bantu Penyusun Soal":
- Matikan saklar = dikunci (kartu bergembok, alamat langsung ditolak).
- Centang "Sembunyikan dari menu" (hanya berlaku saat dikunci) = hilang dari semua menu.
- Nyalakan saklar = muncul kembali untuk semua.
Developer selalu tetap melihat dan bisa membukanya.

## Dibuka di Chrome
- Android (PWA/WebAPK): memakai `intent://` ke Chrome.
- iPhone/iPad: skema `googlechromes://` (Chrome harus terpasang).
- Desktop (PWA): browser tidak mengizinkan situs memaksa Chrome; tampil kotak panduan + tombol "Salin tautan".
- Bila halaman terlanjur terbuka di dalam PWA (mis. dari bookmark), halaman menampilkan kotak panduan yang sama dan alat tidak bisa dipakai di situ.
