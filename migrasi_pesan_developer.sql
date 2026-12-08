-- =====================================================================
-- PESAN PRIBADI DEVELOPER -> GURU / STAF
-- Developer mengirim pesan pribadi ke guru atau staf tertentu. Pesan TIDAK masuk
-- ke obrolan: muncul sebagai kotak di TENGAH LAYAR penerima (pesan-developer.js)
-- dan tetap tampil sampai penerima menekan "Sudah saya baca".
-- Jalankan di Supabase -> SQL Editor. Aman dijalankan ulang.
-- Syarat: migrasi_developer.sql (is_developer) dan migrasi_pengguna_online.sql.
--
-- Cara kerja:
--  * Hanya developer yang bisa MENGIRIM (fungsi dev_pesan_kirim) dan melihat riwayat.
--  * Penerima hanya akun berperan guru atau staf.
--  * Penerima hanya bisa MEMBACA pesannya sendiri (RLS) dan menandai dibaca lewat
--    fungsi pesan_dev_tandai_dibaca(). Tabel tertutup untuk tulis langsung.
--  * Pesan lebih dari 90 hari dibersihkan otomatis saat ada pesan baru.
-- =====================================================================

-- 1. Tabel pesan
create table if not exists public.pesan_developer (
  id            uuid primary key default gen_random_uuid(),
  penerima_id   uuid not null references public.profiles (id) on delete cascade,
  pengirim_id   uuid references auth.users (id) on delete set null,
  pengirim_nama text,
  judul         text,
  isi           text not null check (char_length(isi) between 1 and 1500),
  dibuat_pada   timestamptz not null default now(),
  dibaca_pada   timestamptz
);
create index if not exists pesan_developer_penerima_idx
  on public.pesan_developer (penerima_id, dibaca_pada, dibuat_pada);
create index if not exists pesan_developer_waktu_idx
  on public.pesan_developer (dibuat_pada desc);

alter table public.pesan_developer enable row level security;

drop policy if exists pesan_developer_baca on public.pesan_developer;
create policy pesan_developer_baca on public.pesan_developer
  for select to authenticated
  using (penerima_id = auth.uid() or public.is_developer());
-- Tanpa policy insert/update/delete: tulis hanya lewat fungsi di bawah.

revoke all on table public.pesan_developer from anon, authenticated;
grant select on table public.pesan_developer to authenticated;

-- Realtime: pesan langsung muncul di layar penerima yang sedang online.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'pesan_developer'
  ) then
    alter publication supabase_realtime add table public.pesan_developer;
  end if;
end $$;

-- 2. Daftar calon penerima (guru & staf) + status online. Hanya developer.
create or replace function public.dev_pesan_penerima()
returns table (
  id       uuid,
  nama     text,
  peran    text,
  email    text,
  online   boolean
)
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
begin
  if not public.is_developer() then
    raise exception 'Hanya developer yang boleh memanggil dev_pesan_penerima' using errcode = '42501';
  end if;
  return query
  select p.id,
         coalesce(p.nama, u.email, '(tanpa nama)')::text,
         p.role::text,
         u.email::text,
         coalesce(o.terakhir_aktif > now() - interval '3 minutes', false)
  from public.profiles p
  join auth.users u on u.id = p.id
  left join public.pengguna_online o on o.user_id = p.id
  where p.role::text in ('guru', 'staf')
  order by p.role::text, p.nama
  limit 2000;
end;
$$;
revoke all on function public.dev_pesan_penerima() from public, anon;
grant execute on function public.dev_pesan_penerima() to authenticated;

-- 3. Kirim pesan ke satu atau beberapa penerima. Hanya developer.
--    Mengembalikan jumlah pesan yang terkirim (id yang bukan guru/staf dilewati).
create or replace function public.dev_pesan_kirim(
  p_penerima uuid[],
  p_judul    text,
  p_isi      text
)
returns integer
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_nama  text;
  v_judul text := nullif(left(btrim(coalesce(p_judul, '')), 120), '');
  v_isi   text := btrim(coalesce(p_isi, ''));
  v_n     integer;
begin
  if not public.is_developer() then
    raise exception 'Hanya developer yang boleh mengirim pesan' using errcode = '42501';
  end if;
  if char_length(v_isi) = 0 then
    raise exception 'Pesan kosong' using errcode = '22023';
  end if;
  if char_length(v_isi) > 1500 then
    raise exception 'Pesan terlalu panjang (maksimal 1500 karakter)' using errcode = '22023';
  end if;
  if p_penerima is null or coalesce(array_length(p_penerima, 1), 0) = 0 then
    raise exception 'Pilih minimal satu penerima' using errcode = '22023';
  end if;
  if array_length(p_penerima, 1) > 500 then
    raise exception 'Terlalu banyak penerima (maksimal 500 sekali kirim)' using errcode = '22023';
  end if;

  select coalesce(p.nama, 'Developer') into v_nama from public.profiles p where p.id = auth.uid();

  insert into public.pesan_developer (penerima_id, pengirim_id, pengirim_nama, judul, isi)
  select p.id, auth.uid(), coalesce(v_nama, 'Developer'), v_judul, v_isi
  from public.profiles p
  where p.id = any (p_penerima)
    and p.role::text in ('guru', 'staf');
  get diagnostics v_n = row_count;

  delete from public.pesan_developer where dibuat_pada < now() - interval '90 days';
  return v_n;
end;
$$;
revoke all on function public.dev_pesan_kirim(uuid[], text, text) from public, anon;
grant execute on function public.dev_pesan_kirim(uuid[], text, text) to authenticated;

-- 4. Penerima menandai pesannya sebagai sudah dibaca.
create or replace function public.pesan_dev_tandai_dibaca(p_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare v_n integer;
begin
  update public.pesan_developer
     set dibaca_pada = now()
   where id = p_id
     and penerima_id = auth.uid()
     and dibaca_pada is null;
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.pesan_dev_tandai_dibaca(uuid) from public, anon;
grant execute on function public.pesan_dev_tandai_dibaca(uuid) to authenticated;

-- 5. Riwayat pesan terkirim (hanya developer).
create or replace function public.dev_pesan_riwayat(p_batas int default 100)
returns table (
  id            uuid,
  penerima_id   uuid,
  penerima_nama text,
  penerima_peran text,
  judul         text,
  isi           text,
  dibuat_pada   timestamptz,
  dibaca_pada   timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
begin
  if not public.is_developer() then
    raise exception 'Hanya developer yang boleh melihat riwayat pesan' using errcode = '42501';
  end if;
  p_batas := least(greatest(coalesce(p_batas, 100), 1), 500);
  return query
  select m.id, m.penerima_id, coalesce(p.nama, '(tanpa nama)')::text, p.role::text,
         m.judul, m.isi, m.dibuat_pada, m.dibaca_pada
  from public.pesan_developer m
  left join public.profiles p on p.id = m.penerima_id
  order by m.dibuat_pada desc
  limit p_batas;
end;
$$;
revoke all on function public.dev_pesan_riwayat(int) from public, anon;
grant execute on function public.dev_pesan_riwayat(int) to authenticated;

-- 6. Hapus pesan (hanya developer). Pesan yang belum dibaca juga ikut hilang
--    sehingga tidak muncul lagi di layar penerima.
create or replace function public.dev_pesan_hapus(p_ids uuid[])
returns integer
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare v_n integer;
begin
  if not public.is_developer() then
    raise exception 'Hanya developer yang boleh menghapus pesan' using errcode = '42501';
  end if;
  delete from public.pesan_developer where id = any (coalesce(p_ids, '{}'::uuid[]));
  get diagnostics v_n = row_count;
  return v_n;
end;
$$;
revoke all on function public.dev_pesan_hapus(uuid[]) from public, anon;
grant execute on function public.dev_pesan_hapus(uuid[]) to authenticated;
