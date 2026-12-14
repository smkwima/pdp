-- =====================================================================
-- PSAJ (Penilaian Sumatif Akhir Jenjang) + PENUGASAN "PENYUSUN SOAL PSAJ"
-- Jalankan SEKALI di Supabase PDP (project rapor) -> SQL Editor. Aman diulang.
--
-- 1. mata_pelajaran.untuk_psaj : mapel yang diujikan di PSAJ (di luar semester 1-6).
--    Dicentang di Admin > Mata Pelajaran (pilihan Semester: "PSAJ" / "Hanya PSAJ").
-- 2. penyusun_soal_psaj        : guru yang ditugasi menyusun soal PSAJ untuk satu mapel
--    (per tahun ajaran). Satu mapel boleh punya lebih dari satu penyusun.
-- =====================================================================

alter table public.mata_pelajaran
  add column if not exists untuk_psaj boolean not null default false;

create table if not exists public.penyusun_soal_psaj (
  id               uuid primary key default gen_random_uuid(),
  guru_id          uuid not null references public.profiles(id) on delete cascade,
  mapel_id         uuid not null references public.mata_pelajaran(id) on delete cascade,
  tahun_ajaran_id  uuid not null references public.tahun_ajaran(id) on delete cascade,
  dibuat_pada      timestamptz not null default now(),
  unique (guru_id, mapel_id, tahun_ajaran_id)
);

create index if not exists penyusun_soal_psaj_ta_idx on public.penyusun_soal_psaj (tahun_ajaran_id);
create index if not exists penyusun_soal_psaj_guru_idx on public.penyusun_soal_psaj (guru_id);

alter table public.penyusun_soal_psaj enable row level security;

create or replace function public.psaj_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role::text = 'admin');
$$;
grant execute on function public.psaj_is_admin() to authenticated;

-- Admin: kelola penuh
drop policy if exists penyusun_soal_psaj_admin on public.penyusun_soal_psaj;
create policy penyusun_soal_psaj_admin on public.penyusun_soal_psaj
  for all to authenticated
  using (public.psaj_is_admin())
  with check (public.psaj_is_admin());

-- Guru: hanya melihat penugasannya sendiri
drop policy if exists penyusun_soal_psaj_guru_baca on public.penyusun_soal_psaj;
create policy penyusun_soal_psaj_guru_baca on public.penyusun_soal_psaj
  for select to authenticated
  using (guru_id = auth.uid());

-- Kepala Sekolah: lihat semua
drop policy if exists penyusun_soal_psaj_kepsek_baca on public.penyusun_soal_psaj;
create policy penyusun_soal_psaj_kepsek_baca on public.penyusun_soal_psaj
  for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role::text = 'kepsek'));

-- Pengawas: hak baca seperti tabel penugasan lain (bila is_pengawas() sudah ada)
do $$
begin
  if to_regprocedure('public.is_pengawas()') is not null then
    execute 'drop policy if exists pengawas_lihat on public.penyusun_soal_psaj';
    execute 'create policy pengawas_lihat on public.penyusun_soal_psaj for select to authenticated using (public.is_pengawas())';
  end if;
end $$;

notify pgrst, 'reload schema';
