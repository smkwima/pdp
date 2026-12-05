-- =====================================================================
-- DAFTARKAN "GURUMALASMASAKINI" KE KUNCI/SEMBUNYIKAN APLIKASI (role Developer)
-- Jalankan di Supabase PDP -> SQL Editor. Aman dijalankan ulang.
-- Syarat: migrasi_developer.sql (+ migrasi_sembunyikan_aplikasi.sql) sudah dijalankan.
-- Kode harus sama dengan akses-guard.js ('gurumalas').
-- =====================================================================
insert into public.akses_aplikasi (kode, nama) values ('gurumalas', 'GuruMalasMasakini')
on conflict (kode) do nothing;
