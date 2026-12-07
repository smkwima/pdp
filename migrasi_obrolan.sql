-- =====================================================================
-- OBROLAN KOORDINASI (floating) — satu ruang bersama untuk guru, kepala sekolah,
-- staf, pengawas, dan developer. Admin dan siswa TIDAK bisa membaca / menulis.
-- Jalankan di Supabase -> SQL Editor. Aman dijalankan ulang.
-- Syarat: migrasi_developer.sql (is_developer) dan migrasi_pengguna_online.sql sudah dijalankan.
--
--  - Pesan hanya bisa dikirim lewat obrolan_kirim() (nama & peran diambil dari server,
--    tidak bisa dipalsukan; maks. 1000 karakter; maks. 20 pesan per menit per orang).
--  - Hapus pesan: pengirimnya sendiri, atau developer.
--  - Pesan lebih dari 30 hari dibersihkan otomatis.
--  - Daftar yang online diambil dari tabel pengguna_online (detak dari akses-guard.js).
-- =====================================================================

-- 0. Admin dan developer TIDAK dicatat online (tidak muncul di daftar online mana pun).
create or replace function public.online_ping(p_halaman text default null)
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_uid   uuid := auth.uid();
  v_peran text;
begin
  if v_uid is null then return; end if;

  select p.role::text into v_peran from public.profiles p where p.id = v_uid;

  if v_peran in ('admin', 'developer') then
    delete from public.pengguna_online where user_id = v_uid;
    return;
  end if;

  insert into public.pengguna_online (user_id, terakhir_aktif, halaman)
  values (v_uid, now(), left(p_halaman, 80))
  on conflict (user_id) do update
    set terakhir_aktif = now(),
        halaman        = excluded.halaman;
end;
$$;
revoke all on function public.online_ping(text) from public, anon;
grant execute on function public.online_ping(text) to authenticated;

-- Bersihkan sisa catatan online milik developer/admin yang sudah terlanjur ada.
delete from public.pengguna_online o
using public.profiles p
where p.id = o.user_id and p.role::text in ('admin', 'developer');

-- 1. Siapa yang boleh ikut obrolan
create or replace function public.obrolan_boleh()
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1 from public.profiles p
    where p.id = auth.uid()
      and p.role::text in ('guru', 'kepsek', 'staf', 'pengawas', 'developer')
  );
$$;
revoke all on function public.obrolan_boleh() from public, anon;
grant execute on function public.obrolan_boleh() to authenticated;

-- 2. Tabel pesan
create table if not exists public.obrolan_pesan (
  id          bigint generated always as identity primary key,
  dibuat_pada timestamptz not null default now(),
  user_id     uuid not null references auth.users (id) on delete cascade,
  nama        text not null,
  peran       text not null,
  isi         text not null check (char_length(isi) between 1 and 1000)
);
create index if not exists obrolan_pesan_waktu_idx on public.obrolan_pesan (dibuat_pada desc);

alter table public.obrolan_pesan enable row level security;
drop policy if exists obrolan_baca on public.obrolan_pesan;
create policy obrolan_baca on public.obrolan_pesan
  for select to authenticated using (public.obrolan_boleh());
-- Tanpa policy insert/update/delete: tulis hanya lewat fungsi di bawah.

revoke all on table public.obrolan_pesan from anon, authenticated;
grant select on table public.obrolan_pesan to authenticated;

-- Realtime: pesan baru muncul langsung tanpa memuat ulang (aman dijalankan ulang).
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'obrolan_pesan'
  ) then
    alter publication supabase_realtime add table public.obrolan_pesan;
  end if;
end $$;

-- 3. Kirim pesan
create or replace function public.obrolan_kirim(p_isi text)
returns bigint
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
declare
  v_uid   uuid := auth.uid();
  v_nama  text;
  v_peran text;
  v_isi   text := btrim(coalesce(p_isi, ''));
  v_id    bigint;
begin
  if v_uid is null or not public.obrolan_boleh() then
    raise exception 'Anda tidak punya akses ke obrolan' using errcode = '42501';
  end if;
  if char_length(v_isi) = 0 then
    raise exception 'Pesan kosong' using errcode = '22023';
  end if;
  if char_length(v_isi) > 1000 then
    raise exception 'Pesan terlalu panjang (maksimal 1000 karakter)' using errcode = '22023';
  end if;
  if (select count(*) from public.obrolan_pesan
      where user_id = v_uid and dibuat_pada > now() - interval '1 minute') >= 20 then
    raise exception 'Terlalu cepat, tunggu sebentar' using errcode = '54000';
  end if;

  select coalesce(p.nama, '(tanpa nama)'), p.role::text into v_nama, v_peran
  from public.profiles p where p.id = v_uid;

  insert into public.obrolan_pesan (user_id, nama, peran, isi)
  values (v_uid, v_nama, v_peran, v_isi)
  returning id into v_id;

  delete from public.obrolan_pesan where dibuat_pada < now() - interval '30 days';
  return v_id;
end;
$$;
revoke all on function public.obrolan_kirim(text) from public, anon;
grant execute on function public.obrolan_kirim(text) to authenticated;

-- 4. Hapus pesan (milik sendiri, atau developer)
create or replace function public.obrolan_hapus(p_id bigint)
returns void
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  if auth.uid() is null or not public.obrolan_boleh() then
    raise exception 'Anda tidak punya akses ke obrolan' using errcode = '42501';
  end if;
  delete from public.obrolan_pesan
  where id = p_id and (user_id = auth.uid() or public.is_developer());
end;
$$;
revoke all on function public.obrolan_hapus(bigint) from public, anon;
grant execute on function public.obrolan_hapus(bigint) to authenticated;

-- 5. Siapa yang online (peserta obrolan saja; aktif dalam 3 menit terakhir)
create or replace function public.obrolan_online()
returns table (
  id             uuid,
  nama           text,
  peran          text,
  terakhir_aktif timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
begin
  if auth.uid() is null or not public.obrolan_boleh() then
    raise exception 'Anda tidak punya akses ke obrolan' using errcode = '42501';
  end if;
  return query
  select o.user_id, coalesce(p.nama, '(tanpa nama)')::text, p.role::text, o.terakhir_aktif
  from public.pengguna_online o
  join public.profiles p on p.id = o.user_id
  where o.terakhir_aktif > now() - interval '3 minutes'
    and p.role::text in ('guru', 'kepsek', 'staf', 'pengawas', 'developer')
  order by p.nama;
end;
$$;
revoke all on function public.obrolan_online() from public, anon;
grant execute on function public.obrolan_online() to authenticated;
