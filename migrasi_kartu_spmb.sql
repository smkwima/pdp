-- Admin menyalakan / mematikan kartu "Pendaftar SPMB" di dashboard.
-- Jalankan di Supabase PDP > SQL Editor. Aman diulang (pilihan admin tidak tertimpa).
create table if not exists public.pengaturan_dashboard (
  kunci       text primary key,
  tampil      boolean not null default true,
  diubah_pada timestamptz not null default now()
);
insert into public.pengaturan_dashboard (kunci) values ('kartu_spmb') on conflict (kunci) do nothing;

alter table public.pengaturan_dashboard enable row level security;
drop policy if exists pd_baca on public.pengaturan_dashboard;
create policy pd_baca on public.pengaturan_dashboard for select to authenticated using (true);
drop policy if exists pd_tulis on public.pengaturan_dashboard;
create policy pd_tulis on public.pengaturan_dashboard for all to authenticated
  using (exists (select 1 from public.profiles where id = auth.uid() and role::text = 'admin'))
  with check (exists (select 1 from public.profiles where id = auth.uid() and role::text = 'admin'));
