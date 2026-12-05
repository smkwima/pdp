-- =====================================================================
-- PILIHAN TAMPILAN KARTU PORTAL (Ikon / Anime), disimpan per akun
-- Jalankan di Supabase PDP -> SQL Editor. Aman dijalankan ulang.
-- Tiap pengguna hanya bisa membaca & mengubah barisnya sendiri.
-- =====================================================================
create table if not exists public.preferensi_tampilan (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  tampilan    text not null default 'anime' check (tampilan in ('ikon', 'anime')),
  diubah_pada timestamptz not null default now()
);

alter table public.preferensi_tampilan enable row level security;

drop policy if exists pref_tampilan_baca on public.preferensi_tampilan;
create policy pref_tampilan_baca on public.preferensi_tampilan
  for select to authenticated using (user_id = auth.uid());

drop policy if exists pref_tampilan_tambah on public.preferensi_tampilan;
create policy pref_tampilan_tambah on public.preferensi_tampilan
  for insert to authenticated with check (user_id = auth.uid());

drop policy if exists pref_tampilan_ubah on public.preferensi_tampilan;
create policy pref_tampilan_ubah on public.preferensi_tampilan
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
