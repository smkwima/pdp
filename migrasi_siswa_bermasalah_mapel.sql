-- =====================================================================
-- SISWA BERMASALAH DI MAPEL — guru mapel menandai siswa, wali kelas
-- menindaklanjuti. Jalankan di Supabase -> SQL Editor. Aman dijalankan ulang.
--
-- Alur status:  baru -> ditindaklanjuti -> selesai
-- Hak akses:
--   * Guru mapel : menambah tanda untuk mapel + kelas yang ia ampu, melihat
--                  tanda miliknya, menghapus tanda yang masih berstatus "baru".
--   * Wali kelas : melihat semua tanda untuk kelas walinya (tahun ajaran sama),
--                  mengisi status + catatan tindak lanjut.
--   * Kepsek/Admin: hanya melihat.
-- =====================================================================

-- 1) Tabel. Tipe siswa_id & kelas_id mengikuti tipe id di tabel aslinya.
do $$
declare
  v_siswa text;
  v_kelas text;
begin
  select format_type(a.atttypid, a.atttypmod) into v_siswa
    from pg_attribute a
   where a.attrelid = 'public.siswa'::regclass and a.attname = 'id' and not a.attisdropped;
  select format_type(a.atttypid, a.atttypmod) into v_kelas
    from pg_attribute a
   where a.attrelid = 'public.kelas'::regclass and a.attname = 'id' and not a.attisdropped;
  if v_siswa is null or v_kelas is null then
    raise exception 'Tabel public.siswa atau public.kelas (kolom id) tidak ditemukan.';
  end if;

  execute format($f$
    create table if not exists public.siswa_bermasalah_mapel (
      id                  uuid primary key default gen_random_uuid(),
      siswa_id            %s not null references public.siswa(id) on delete cascade,
      kelas_id            %s not null references public.kelas(id) on delete cascade,
      mapel_id            uuid not null references public.mata_pelajaran(id) on delete cascade,
      tahun_ajaran_id     uuid not null references public.tahun_ajaran(id) on delete cascade,
      guru_id             uuid not null references public.profiles(id) on delete cascade,
      kategori            text not null default 'lainnya'
                          check (kategori in ('nilai', 'kehadiran', 'sikap', 'tugas', 'lainnya')),
      catatan             text not null,
      status              text not null default 'baru'
                          check (status in ('baru', 'ditindaklanjuti', 'selesai')),
      tindak_lanjut       text,
      tindak_lanjut_oleh  uuid references public.profiles(id) on delete set null,
      tindak_lanjut_pada  timestamptz,
      dibuat_pada         timestamptz not null default now(),
      diubah_pada         timestamptz not null default now()
    )$f$, v_siswa, v_kelas);
end $$;

create index if not exists sbm_kelas_idx on public.siswa_bermasalah_mapel (kelas_id, tahun_ajaran_id, status);
create index if not exists sbm_guru_idx  on public.siswa_bermasalah_mapel (guru_id, tahun_ajaran_id);

-- 2) Trigger: jaga kolom supaya tiap peran hanya mengubah bagiannya.
create or replace function public.sbm_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_wali    boolean;
  v_pemilik boolean;
begin
  v_pemilik := (old.guru_id = auth.uid());
  v_wali := exists (
    select 1 from public.wali_kelas w
     where w.guru_id = auth.uid()
       and w.kelas_id = old.kelas_id
       and w.tahun_ajaran_id = old.tahun_ajaran_id
  );

  -- Kolom identitas tidak boleh berubah.
  new.siswa_id := old.siswa_id;
  new.kelas_id := old.kelas_id;
  new.mapel_id := old.mapel_id;
  new.tahun_ajaran_id := old.tahun_ajaran_id;
  new.guru_id := old.guru_id;
  new.dibuat_pada := old.dibuat_pada;

  -- Hanya wali kelas yang boleh mengubah status & tindak lanjut.
  if not v_wali then
    new.status := old.status;
    new.tindak_lanjut := old.tindak_lanjut;
    new.tindak_lanjut_oleh := old.tindak_lanjut_oleh;
    new.tindak_lanjut_pada := old.tindak_lanjut_pada;
  end if;

  -- Hanya guru pembuat yang boleh mengubah isi tanda.
  if not v_pemilik then
    new.kategori := old.kategori;
    new.catatan := old.catatan;
  end if;

  if v_wali and (new.status is distinct from old.status
                 or new.tindak_lanjut is distinct from old.tindak_lanjut) then
    new.tindak_lanjut_oleh := auth.uid();
    new.tindak_lanjut_pada := now();
  end if;

  new.diubah_pada := now();
  return new;
end;
$$;

drop trigger if exists sbm_before_update on public.siswa_bermasalah_mapel;
create trigger sbm_before_update
  before update on public.siswa_bermasalah_mapel
  for each row execute function public.sbm_before_update();

-- 3) RLS
alter table public.siswa_bermasalah_mapel enable row level security;

drop policy if exists sbm_select on public.siswa_bermasalah_mapel;
create policy sbm_select on public.siswa_bermasalah_mapel
  for select to authenticated
  using (
    guru_id = auth.uid()
    or exists (select 1 from public.wali_kelas w
                where w.guru_id = auth.uid()
                  and w.kelas_id = siswa_bermasalah_mapel.kelas_id
                  and w.tahun_ajaran_id = siswa_bermasalah_mapel.tahun_ajaran_id)
    or exists (select 1 from public.profiles p
                where p.id = auth.uid() and p.role::text in ('kepsek', 'admin'))
  );

drop policy if exists sbm_insert on public.siswa_bermasalah_mapel;
create policy sbm_insert on public.siswa_bermasalah_mapel
  for insert to authenticated
  with check (
    guru_id = auth.uid()
    and exists (select 1 from public.penugasan_guru pg
                 where pg.guru_id = auth.uid()
                   and pg.mapel_id = siswa_bermasalah_mapel.mapel_id
                   and pg.kelas_id = siswa_bermasalah_mapel.kelas_id
                   and pg.tahun_ajaran_id = siswa_bermasalah_mapel.tahun_ajaran_id)
  );

drop policy if exists sbm_update on public.siswa_bermasalah_mapel;
create policy sbm_update on public.siswa_bermasalah_mapel
  for update to authenticated
  using (
    guru_id = auth.uid()
    or exists (select 1 from public.wali_kelas w
                where w.guru_id = auth.uid()
                  and w.kelas_id = siswa_bermasalah_mapel.kelas_id
                  and w.tahun_ajaran_id = siswa_bermasalah_mapel.tahun_ajaran_id)
  )
  with check (
    guru_id = auth.uid()
    or exists (select 1 from public.wali_kelas w
                where w.guru_id = auth.uid()
                  and w.kelas_id = siswa_bermasalah_mapel.kelas_id
                  and w.tahun_ajaran_id = siswa_bermasalah_mapel.tahun_ajaran_id)
  );

drop policy if exists sbm_delete on public.siswa_bermasalah_mapel;
create policy sbm_delete on public.siswa_bermasalah_mapel
  for delete to authenticated
  using (guru_id = auth.uid() and status = 'baru');

revoke all on public.siswa_bermasalah_mapel from anon;
grant select, insert, update, delete on public.siswa_bermasalah_mapel to authenticated;
