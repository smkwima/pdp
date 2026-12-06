-- =====================================================================
-- TAMPIL / SEMBUNYIKAN APLIKASI PER ROLE (diatur oleh role Developer)
-- Jalankan di Supabase -> SQL Editor. Aman dijalankan ulang.
-- Syarat: migrasi_developer.sql sudah dijalankan.
--
-- Tabel akses_aplikasi_role: satu baris per (aplikasi, role).
--   tampil = true   -> aplikasi muncul untuk role itu (sama seperti biasa)
--   tampil = false  -> aplikasi hilang dari portal, menu bawah, menu "Aplikasi"
--                      dan kartu dashboard untuk role itu, DAN alamat langsungnya
--                      ditolak ("tidak tersedia untuk peran Anda").
--   tidak ada baris -> dianggap tampil (perilaku lama tidak berubah).
-- Kunci global (akses_aplikasi.aktif) tetap berjalan sendiri dan mengalahkan
-- pengaturan ini. Developer selalu bisa melihat semua aplikasi.
-- RLS: semua login boleh membaca, hanya developer yang boleh mengubah.
-- =====================================================================
create table if not exists public.akses_aplikasi_role (
  kode        text not null references public.akses_aplikasi(kode) on delete cascade,
  role        text not null check (role in ('admin', 'guru', 'kepsek', 'staf', 'pengawas')),
  tampil      boolean not null default true,
  diubah_pada timestamptz not null default now(),
  primary key (kode, role)
);

alter table public.akses_aplikasi_role enable row level security;

drop policy if exists akses_role_baca on public.akses_aplikasi_role;
create policy akses_role_baca on public.akses_aplikasi_role
  for select to authenticated using (true);

drop policy if exists akses_role_tulis on public.akses_aplikasi_role;
create policy akses_role_tulis on public.akses_aplikasi_role
  for all to authenticated
  using (public.is_developer()) with check (public.is_developer());
