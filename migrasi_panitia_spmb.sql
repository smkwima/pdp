-- =====================================================================
-- PENUGASAN "PANITIA SPMB" (guru yang ditugasi sebagai panitia SPMB)
-- Jalankan SEKALI di Supabase PDP (project rapor) -> SQL Editor.
-- Aman dijalankan ulang.
--
-- Guru yang tercatat di tabel ini (untuk tahun ajaran aktif) otomatis
-- mendapat kartu "Pendaftar SPMB" di dashboardnya (jumlah pendaftar,
-- terverifikasi, belum diverifikasi) seperti di dashboard Kepala Sekolah.
-- =====================================================================

create table if not exists public.panitia_spmb (
  id               uuid primary key default gen_random_uuid(),
  guru_id          uuid not null references public.profiles(id) on delete cascade,
  tahun_ajaran_id  uuid not null references public.tahun_ajaran(id) on delete cascade,
  dibuat_pada      timestamptz not null default now(),
  unique (guru_id, tahun_ajaran_id)
);

create index if not exists panitia_spmb_ta_idx on public.panitia_spmb (tahun_ajaran_id);

alter table public.panitia_spmb enable row level security;

-- helper: admin / kepsek (pembaca penuh)
create or replace function public.panitia_spmb_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role::text = 'admin');
$$;
grant execute on function public.panitia_spmb_is_admin() to authenticated;

-- Admin: kelola penuh (tambah / ubah / hapus / lihat)
drop policy if exists panitia_spmb_admin on public.panitia_spmb;
create policy panitia_spmb_admin on public.panitia_spmb
  for all to authenticated
  using (public.panitia_spmb_is_admin())
  with check (public.panitia_spmb_is_admin());

-- Guru: hanya boleh MELIHAT penugasannya sendiri
drop policy if exists panitia_spmb_guru_baca on public.panitia_spmb;
create policy panitia_spmb_guru_baca on public.panitia_spmb
  for select to authenticated
  using (guru_id = auth.uid());

-- Kepala Sekolah: boleh melihat semua (halaman Guru & Penugasan)
drop policy if exists panitia_spmb_kepsek_baca on public.panitia_spmb;
create policy panitia_spmb_kepsek_baca on public.panitia_spmb
  for select to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and p.role::text = 'kepsek'));

-- Pengawas: hak baca seperti tabel penugasan lain (bila is_pengawas() sudah ada)
do $$
begin
  if to_regprocedure('public.is_pengawas()') is not null then
    execute 'drop policy if exists pengawas_lihat on public.panitia_spmb';
    execute 'create policy pengawas_lihat on public.panitia_spmb for select to authenticated using (public.is_pengawas())';
  end if;
end $$;

notify pgrst, 'reload schema';
