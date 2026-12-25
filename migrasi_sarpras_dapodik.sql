-- Jalankan SETELAH migrasi_tugas_tambahan.sql (aman diulang).
create table if not exists public.sarpras_dapodik (
  id bigint generated always as identity primary key,
  jenis text not null check (jenis in ('tanah','bangunan','ruang','alat','angkutan','buku')),
  data jsonb not null default '{}'::jsonb,
  diubah_pada timestamptz not null default now()
);
alter table public.sarpras_dapodik enable row level security;
drop policy if exists sd_baca on public.sarpras_dapodik;
create policy sd_baca on public.sarpras_dapodik for select to authenticated using (public.boleh_sarpras());
drop policy if exists sd_tulis on public.sarpras_dapodik;
create policy sd_tulis on public.sarpras_dapodik for all to authenticated
  using (public.kelola_sarpras()) with check (public.kelola_sarpras());
-- Pindahkan data barang versi lama ke tab Alat (sekali saja).
insert into public.sarpras_dapodik (jenis, data)
select 'alat', jsonb_build_object('nama', nama, 'spesifikasi', concat_ws(' ', kode_barang, ruang, keterangan), 'jumlah', jumlah,
  'laik', case when kondisi = 'Baik' then jumlah else 0 end, 'asal_id', id)
from public.sarpras_barang b
where not exists (select 1 from public.sarpras_dapodik d where d.data->>'asal_id' = b.id::text);
