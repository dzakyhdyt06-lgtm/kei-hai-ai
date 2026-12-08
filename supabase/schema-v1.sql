create extension if not exists pgcrypto;

create table if not exists public.project_types (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  name text not null,
  description text
);
insert into public.project_types(code,name,description) values
('tank_fabrication','Tank Fabrication','Project fabrikasi tank'),
('forklift','Forklift','Project forklift, instalasi, maintenance, dan service'),
('field_service','Field Service','Pekerjaan lapangan umum')
on conflict (code) do nothing;

create table if not exists public.projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  project_type_id uuid not null references public.project_types(id),
  name text not null,
  customer_name text,
  site_name text,
  site_address text,
  purchase_order_no text,
  quotation_no text,
  description text,
  start_date date,
  target_end_date date,
  actual_end_date date,
  status text not null default 'draft'
    check (status in ('draft','in_progress','awaiting_review','completed','archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists projects_owner_idx on public.projects(owner_id);
create index if not exists projects_created_idx on public.projects(created_at desc);

-- updated_at diperbarui otomatis setiap kali baris project diubah.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists projects_set_updated_at on public.projects;
create trigger projects_set_updated_at
before update on public.projects
for each row execute function public.set_updated_at();

-- File ini aman dijalankan ulang: policy lama dihapus dulu sebelum dibuat kembali.
alter table public.projects enable row level security;
drop policy if exists "owner reads own projects" on public.projects;
create policy "owner reads own projects" on public.projects
for select using (owner_id = auth.uid());
drop policy if exists "owner creates own projects" on public.projects;
create policy "owner creates own projects" on public.projects
for insert with check (owner_id = auth.uid());
drop policy if exists "owner updates own projects" on public.projects;
create policy "owner updates own projects" on public.projects
for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
drop policy if exists "owner deletes own projects" on public.projects;
create policy "owner deletes own projects" on public.projects
for delete using (owner_id = auth.uid());

-- Project types are reference data, readable by authenticated users.
alter table public.project_types enable row level security;
drop policy if exists "authenticated reads project types" on public.project_types;
create policy "authenticated reads project types" on public.project_types
for select to authenticated using (true);

-- Supabase baru tidak otomatis memberi izin tabel ke role "authenticated".
-- RLS di atas tetap membatasi setiap user ke datanya sendiri.
grant usage on schema public to authenticated;
grant select on public.project_types to authenticated;
grant select, insert, update, delete on public.projects to authenticated;

-- Jenis project diketik bebas di form; user yang login boleh menambah jenis baru.
grant insert on public.project_types to authenticated;
drop policy if exists "authenticated creates project types" on public.project_types;
create policy "authenticated creates project types" on public.project_types
for insert to authenticated with check (length(trim(name)) between 1 and 60);
