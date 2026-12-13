-- TUGAS LUAR: tambah kolom alamat tujuan (diisi manual oleh guru).
-- Jalankan di project PRESENSI (nrwexyezcbmsokelgkmp) > SQL Editor. Aman dijalankan ulang.
-- Jalankan SEBELUM deploy presensi-api.ts. Tugas Luar lama tetap ada (alamat kosong).
alter table public.presensi_tugas add column if not exists alamat text;
