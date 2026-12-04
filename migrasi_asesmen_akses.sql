-- =====================================================================
-- DAFTARKAN "ASESMEN" KE KUNCI/SEMBUNYIKAN APLIKASI (role Developer)
-- Jalankan di Supabase PDP -> SQL Editor. Aman dijalankan ulang.
-- Syarat: migrasi_developer.sql (+ migrasi_sembunyikan_aplikasi.sql) sudah dijalankan.
-- =====================================================================
insert into public.akses_aplikasi (kode, nama) values ('asesmen', 'Asesmen')
on conflict (kode) do nothing;
