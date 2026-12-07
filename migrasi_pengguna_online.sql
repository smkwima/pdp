-- =====================================================================
-- PENGGUNA ONLINE (khusus developer)
-- Jalankan di Supabase -> SQL Editor. Aman dijalankan ulang.
-- Syarat: migrasi_developer.sql (is_developer) dan migrasi_akun.sql sudah dijalankan.
--
-- Cara kerja:
--  - Setiap halaman yang memasang akses-guard.js mengirim "detak" (online_ping)
--    tiap ~60 detik selama tab terlihat. Yang tercatat hanya waktu terakhir aktif
--    dan nama halaman; satu baris per pengguna.
--  - Admin TIDAK dicatat sama sekali. Developer dicatat (dipakai obrolan) tetapi tidak
--    pernah ditampilkan di tab Pengguna Online.
--  - Hanya developer yang bisa membaca daftar (dev_pengguna_online). Tabelnya
--    tertutup rapat: browser tidak bisa membaca/menulis langsung.
--  - Dianggap online bila detak terakhir kurang dari 3 menit lalu.
-- =====================================================================

create table if not exists public.pengguna_online (
  user_id        uuid primary key references auth.users (id) on delete cascade,
  terakhir_aktif timestamptz not null default now(),
  halaman        text
);
create index if not exists pengguna_online_aktif_idx on public.pengguna_online (terakhir_aktif desc);

alter table public.pengguna_online enable row level security;
-- Sengaja tanpa policy: semua akses lewat fungsi di bawah.
revoke all on table public.pengguna_online from anon, authenticated;

-- 1. Detak dari browser pengguna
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

  -- Admin tidak dipantau (hapus sisa baris bila perannya baru berubah).
  if v_peran = 'admin' then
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

-- 2. Saat pengguna menekan Keluar: langsung dianggap offline
create or replace function public.online_keluar()
returns void
language sql
security definer
set search_path = public, pg_catalog
as $$
  delete from public.pengguna_online where user_id = auth.uid();
$$;
revoke all on function public.online_keluar() from public, anon;
grant execute on function public.online_keluar() to authenticated;

-- 3. Daftar yang sedang online (hanya developer)
create or replace function public.dev_pengguna_online(p_menit int default 3)
returns table (
  id             uuid,
  nama           text,
  identitas      text,
  peran          text,
  halaman        text,
  terakhir_aktif timestamptz
)
language plpgsql
stable
security definer
set search_path = public, pg_catalog
as $$
begin
  if not public.is_developer() then
    raise exception 'Hanya developer yang boleh memanggil dev_pengguna_online' using errcode = '42501';
  end if;
  p_menit := least(greatest(coalesce(p_menit, 3), 1), 60);

  return query
  select x.id, x.nama, x.identitas, x.peran, x.halaman, x.terakhir_aktif
  from (
    select o.user_id as id,
           coalesce(p.nama, s.nama, '(tanpa nama)')::text as nama,
           (case when p.id is null and s.id is not null then coalesce(s.nis::text, u.email) else u.email end)::text as identitas,
           coalesce(p.role::text, case when s.id is not null then 'siswa' end, 'tanpa-profil')::text as peran,
           o.halaman::text as halaman,
           o.terakhir_aktif as terakhir_aktif
    from public.pengguna_online o
    join auth.users u on u.id = o.user_id
    left join public.profiles p on p.id = o.user_id
    left join public.siswa    s on s.auth_user_id = o.user_id
    where o.terakhir_aktif > now() - make_interval(mins => p_menit)
  ) x
  where x.peran not in ('admin', 'developer')
  order by x.peran, x.nama
  limit 1000;
end;
$$;
revoke all on function public.dev_pengguna_online(int) from public, anon;
grant execute on function public.dev_pengguna_online(int) to authenticated;
