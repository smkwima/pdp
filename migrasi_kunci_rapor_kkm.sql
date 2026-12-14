-- Saklar aturan: wali kelas yang masih punya nilai mapel di bawah KKM
-- tidak bisa Cetak Rapor kelasnya. Diatur di Pengaturan Sekolah.
-- Default: aktif (true). Aman dijalankan berulang.
alter table public.profil_sekolah
  add column if not exists kunci_cetak_rapor_nilai_kkm boolean not null default true;
