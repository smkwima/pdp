# Penyusun Soal PSAJ (di luar semester)

PSAJ = Penilaian Sumatif Akhir Jenjang. Berada di luar Semester 1–6.

## Yang baru
1. **Admin → E-Rapor → Mata Pelajaran**: pada pilihan **Semester** ada tambahan
   - **Semester Tertentu** → centang semester 1–6 dan/atau **PSAJ**;
   - **Hanya PSAJ (di luar semester)** → mapel tidak masuk semester mana pun, hanya PSAJ.
   Berlaku di form Tambah maupun Edit. Kolom Semester di tabel menampilkan "PSAJ".
2. **Guru & Penugasan → Penyusun Soal PSAJ** (admin): pilih mapel (diambil dari mapel bertanda PSAJ) dan guru,
   lalu **Tetapkan**. Satu mapel boleh punya lebih dari satu penyusun; berlaku per tahun ajaran aktif.
3. Ringkasan penugasan: kartu "Penyusun Soal PSAJ" dan kotak "Mapel PSAJ belum punya penyusun soal".
4. Guru penyusun melihat mapelnya di dashboard (panel Tugas Tambahan → Penyusun Soal PSAJ).
5. Kepala Sekolah / Pengawas: menu Penyusun Soal PSAJ (hanya lihat) di Guru & Penugasan.

## Deploy
1. Supabase PDP → SQL Editor → jalankan **`migrasi_psaj.sql`** (kolom `mata_pelajaran.untuk_psaj` + tabel `penyusun_soal_psaj`).
2. Upload: `admin.html`, `penugasan-admin.html`, `guru-penugasan.html`, `portal.html`.
   (Bila `sw.js` belum naik versi dari paket Panitia SPMB, cukup yang `pdp-v30` itu.)

Catatan: sebelum migrasi dijalankan, daftar Mata Pelajaran tetap tampil normal; hanya menyimpan mapel ber-PSAJ yang butuh kolom baru.
