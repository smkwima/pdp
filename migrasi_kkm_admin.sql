-- =====================================================================
-- ADMIN BISA MELIHAT KKM PER MAPEL DAN PER TINGKAT (beserta gurunya)
-- Jalankan di Supabase (project e-Rapor) -> SQL Editor. Aman dijalankan ulang.
--
-- Menu admin "KKM per Mapel & Tingkat" (admin.html) membaca KKM yang diatur
-- guru di tabel pengaturan_penilaian (per guru + mapel + kelas + tahun ajaran).
-- Migrasi ini HANYA menambah izin BACA untuk admin pada tabel itu; tidak
-- mengubah izin guru dan tidak mengubah data.
-- =====================================================================

create or replace function public.kkm_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.profiles p where p.id = auth.uid() and p.role::text = 'admin');
$$;
grant execute on function public.kkm_is_admin() to authenticated;

drop policy if exists pengaturan_penilaian_admin_baca on public.pengaturan_penilaian;
create policy pengaturan_penilaian_admin_baca on public.pengaturan_penilaian
  for select to authenticated
  using (public.kkm_is_admin());
