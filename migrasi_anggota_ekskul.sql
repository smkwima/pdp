-- Pembina ekstrakurikuler bisa mengisi anggota ekskul binaannya sendiri.
-- Jalankan di Supabase PDP (iejpwxmcqwecejsrezry) > SQL Editor. Aman diulang.
-- Tidak mengubah policy tabel: pembina hanya bisa lewat dua fungsi di bawah.

create or replace function public.pembina_ekskul_saya(p_ekskul text, p_tahun uuid) returns boolean
language sql stable security definer set search_path = public as
$$ select exists (
     select 1 from public.pembina_ekstrakurikuler p
     join public.tahun_ajaran t on t.id = p.tahun_ajaran_id and t.is_aktif
     where p.guru_id = auth.uid() and p.ekstrakurikuler_id::text = p_ekskul and p.tahun_ajaran_id = p_tahun) $$;

-- Siswa aktif satu kelas + tanda sudah jadi anggota atau belum.
create or replace function public.ekskul_siswa_kelas(p_ekskul text, p_tahun uuid, p_kelas text)
returns table (siswa_id text, nis text, nama text, ikut boolean)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.pembina_ekskul_saya(p_ekskul, p_tahun) then
    raise exception 'Anda bukan pembina ekstrakurikuler ini pada tahun ajaran aktif';
  end if;
  return query
    select s.id::text, s.nis::text, s.nama::text,
           exists (select 1 from public.ekstrakurikuler_siswa e
                   where e.siswa_id = s.id and e.ekstrakurikuler_id::text = p_ekskul and e.tahun_ajaran_id = p_tahun)
    from public.siswa_kelas sk
    join public.siswa s on s.id = sk.siswa_id
    where sk.kelas_id::text = p_kelas and sk.tahun_ajaran_id = p_tahun
      and lower(coalesce(nullif(s.status::text, ''), 'aktif')) = 'aktif'
    order by s.nama;
end $$;

-- Simpan anggota dari SATU kelas: yang dicentang ditambahkan, yang tidak dicentang dikeluarkan.
-- Anggota dari kelas lain tidak tersentuh.
create or replace function public.ekskul_simpan_anggota(p_ekskul text, p_tahun uuid, p_kelas text, p_siswa text[])
returns int
language plpgsql security definer set search_path = public as $$
declare jumlah int;
begin
  if not public.pembina_ekskul_saya(p_ekskul, p_tahun) then
    raise exception 'Anda bukan pembina ekstrakurikuler ini pada tahun ajaran aktif';
  end if;

  delete from public.ekstrakurikuler_siswa e
  using public.siswa_kelas sk, public.siswa s
  where e.ekstrakurikuler_id::text = p_ekskul and e.tahun_ajaran_id = p_tahun
    and sk.siswa_id = e.siswa_id and sk.kelas_id::text = p_kelas and sk.tahun_ajaran_id = p_tahun
    and s.id = e.siswa_id and lower(coalesce(nullif(s.status::text, ''), 'aktif')) = 'aktif'
    and not (e.siswa_id::text = any (coalesce(p_siswa, '{}')));

  insert into public.ekstrakurikuler_siswa (siswa_id, ekstrakurikuler_id, tahun_ajaran_id)
  select s.id, x.id, p_tahun
  from public.siswa_kelas sk
  join public.siswa s on s.id = sk.siswa_id
  join public.ekstrakurikuler x on x.id::text = p_ekskul
  where sk.kelas_id::text = p_kelas and sk.tahun_ajaran_id = p_tahun
    and lower(coalesce(nullif(s.status::text, ''), 'aktif')) = 'aktif'
    and s.id::text = any (coalesce(p_siswa, '{}'))
    and not exists (select 1 from public.ekstrakurikuler_siswa e
                    where e.siswa_id = s.id and e.ekstrakurikuler_id = x.id and e.tahun_ajaran_id = p_tahun);

  select count(*) into jumlah
  from public.ekstrakurikuler_siswa e
  join public.siswa_kelas sk on sk.siswa_id = e.siswa_id and sk.tahun_ajaran_id = p_tahun and sk.kelas_id::text = p_kelas
  join public.siswa s on s.id = e.siswa_id and lower(coalesce(nullif(s.status::text, ''), 'aktif')) = 'aktif'
  where e.ekstrakurikuler_id::text = p_ekskul and e.tahun_ajaran_id = p_tahun;
  return jumlah;
end $$;

revoke all on function public.ekskul_siswa_kelas(text, uuid, text) from public, anon;
revoke all on function public.ekskul_simpan_anggota(text, uuid, text, text[]) from public, anon;
grant execute on function public.ekskul_siswa_kelas(text, uuid, text) to authenticated;
grant execute on function public.ekskul_simpan_anggota(text, uuid, text, text[]) to authenticated;
