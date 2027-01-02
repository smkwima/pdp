-- Tugas tambahan staf: Kepegawaian. Jalankan di Supabase PDP (iejpwxmcqwecejsrezry) > SQL Editor.
-- Syarat: migrasi_tugas_tambahan.sql sudah dijalankan. Aman diulang.
-- Staf Kepegawaian perlu MEMBACA profil pegawai untuk rekap, jadwal, dan daftar pegawai presensi.
create or replace function public.kelola_kepegawaian() returns boolean
language sql stable security definer set search_path = public as
$$ select coalesce(public.peran_saya() = 'staf', false)
   and exists (select 1 from public.tugas_tambahan where user_id = auth.uid() and kode = 'kepegawaian') $$;

drop policy if exists p_profiles_kepegawaian_baca on public.profiles;
create policy p_profiles_kepegawaian_baca on public.profiles for select to authenticated
  using (public.kelola_kepegawaian() and role::text in ('guru','staf','kepsek','admin'));
