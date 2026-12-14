# Penugasan "Panitia SPMB" + rekap pendaftar di dashboard guru

Admin menetapkan guru sebagai **Panitia SPMB** di *Guru & Penugasan → Panitia SPMB*.
Guru tersebut otomatis mendapat kartu **Pendaftar SPMB** di dashboardnya (jumlah pendaftar,
terverifikasi, belum diverifikasi), sama seperti di dashboard Kepala Sekolah. Hanya angka,
tanpa data pribadi calon siswa. "Lihat detail" membuka pemilih peran SPMB.

## Urutan deploy
### A. Supabase PDP (project rapor) — SQL Editor
1. Jalankan **`migrasi_panitia_spmb.sql`** (tabel `panitia_spmb` + aturan akses). Aman diulang.

### B. Supabase SPMB
2. SQL Editor → jalankan **`setup_panitia_ringkasan.sql`** (fungsi `spmb_sso_count` kini menerima tiket Kepala Sekolah ATAU panitia).
3. Edge Functions → **deploy ulang `login-sso-pdp`** dengan isi `supabase/functions/login-sso-pdp/index.ts` yang baru
   (menambah peran `panitia`). Tetap matikan "Verify JWT".

### C. Hosting PDP
4. Upload: `panitia-spmb.js` (baru), `portal.html`, `penugasan-admin.html`, `guru-penugasan.html`, `sw.js` (naik `pdp-v30`).

## Cara pakai
- Admin: *Guru & Penugasan → Panitia SPMB* → pilih guru → **Tetapkan**. Cabut dengan **Hapus**.
- Penugasan berlaku per tahun ajaran aktif. Guru panitia juga terlihat di tab *Data Guru* (chip "Panitia SPMB"),
  di *Ringkasan*, dan (hanya lihat) di halaman Guru & Penugasan milik Kepala Sekolah.
- Login Panitia manual di SPMB (kata sandi panitia) tidak berubah.
