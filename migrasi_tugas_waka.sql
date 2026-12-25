-- Jalankan SETELAH migrasi_tugas_tambahan.sql (aman diulang).
create table if not exists public.waka_data (
  id bigint generated always as identity primary key,
  tugas text not null check (tugas in ('waka_kurikulum','waka_kesiswaan','waka_humas')),
  data jsonb not null default '{}'::jsonb,
  diubah_pada timestamptz not null default now()
);
create or replace function public.kelola_tugas(k text) returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce(public.peran_saya() = 'admin', false) or (coalesce(public.peran_saya() in ('guru','staf'), false)
   and exists (select 1 from public.tugas_tambahan where user_id = auth.uid() and kode = k)) $$;
alter table public.waka_data enable row level security;
drop policy if exists wk_baca on public.waka_data;
create policy wk_baca on public.waka_data for select to authenticated
  using (public.kelola_tugas(tugas) or public.peran_saya() = 'kepsek');
drop policy if exists wk_tulis on public.waka_data;
create policy wk_tulis on public.waka_data for all to authenticated
  using (public.kelola_tugas(tugas)) with check (public.kelola_tugas(tugas));
