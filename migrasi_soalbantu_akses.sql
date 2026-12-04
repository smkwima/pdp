-- =====================================================================
-- DAFTARKAN "ALAT BANTU PENYUSUN SOAL" DI DEVELOPER (kunci / sembunyikan dari menu)
-- Jalankan di Supabase PDP (e-Rapor) -> SQL Editor. Aman dijalankan ulang.
-- Syarat: migrasi_developer.sql (+ migrasi_sembunyikan_aplikasi.sql) sudah dijalankan.
-- Setelah ini, aplikasi muncul di developer.html -> Akses Aplikasi.
-- Kode harus sama dengan akses-guard.js ('soalbantu').
-- =====================================================================
insert into public.akses_aplikasi (kode, nama) values ('soalbantu', 'Alat Bantu Penyusun Soal')
on conflict (kode) do nothing;
