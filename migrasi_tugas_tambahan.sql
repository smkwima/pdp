-- Tugas tambahan + aplikasi Sarpras. Jalankan di Supabase SQL Editor (aman diulang).
create table if not exists public.tugas_tambahan (
  user_id uuid not null references public.profiles(id) on delete cascade,
  kode    text not null,
  no_sk   text,
  dibuat_pada timestamptz not null default now(),
  primary key (user_id, kode)
);
create table if not exists public.sarpras_barang (
  id bigint generated always as identity primary key,
  nama text not null,
  kode_barang text,
  ruang text,
  jumlah int not null default 1 check (jumlah >= 0),
  kondisi text not null default 'Baik' check (kondisi in ('Baik','Rusak Ringan','Rusak Berat')),
  tahun int,
  sumber_dana text,
  keterangan text,
  diubah_pada timestamptz not null default now()
);
create or replace function public.peran_saya() returns text
language sql stable security definer set search_path = public as
$$ select role::text from public.profiles where id = auth.uid() $$;

create or replace function public.kelola_sarpras() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce(public.peran_saya() = 'admin', false) or (coalesce(public.peran_saya() in ('guru','staf'), false)
   and exists (select 1 from public.tugas_tambahan where user_id = auth.uid() and kode = 'waka_sarpras')) $$;

create or replace function public.boleh_sarpras() returns boolean
language sql stable security definer set search_path = public as
$$ select public.kelola_sarpras() or coalesce(public.peran_saya() = 'kepsek', false) $$;

alter table public.tugas_tambahan enable row level security;
alter table public.sarpras_barang enable row level security;
drop policy if exists tt_baca on public.tugas_tambahan;
create policy tt_baca on public.tugas_tambahan for select to authenticated
  using (user_id = auth.uid() or public.peran_saya() in ('admin','kepsek'));
drop policy if exists tt_tulis on public.tugas_tambahan;
create policy tt_tulis on public.tugas_tambahan for all to authenticated
  using (public.peran_saya() = 'admin') with check (public.peran_saya() = 'admin');
drop policy if exists sp_baca on public.sarpras_barang;
create policy sp_baca on public.sarpras_barang for select to authenticated using (public.boleh_sarpras());
drop policy if exists sp_tulis on public.sarpras_barang;
create policy sp_tulis on public.sarpras_barang for all to authenticated
  using (public.kelola_sarpras()) with check (public.kelola_sarpras());
