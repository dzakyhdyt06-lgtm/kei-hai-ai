-- KEI HAI AI · Schema v2: foto dokumentasi, dokumen project, dan laporan.
-- Jalankan SETELAH schema-v1.sql. Aman dijalankan ulang.

-- ============ Foto dokumentasi ============
create table if not exists public.project_photos (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null unique,
  category text not null default 'site'
    check (category in ('cover','tools','before','after','workshop','site','other')),
  caption_title text,
  caption_desc text,
  taken_at timestamptz,
  latitude double precision,
  longitude double precision,
  accuracy_m real,
  width integer,
  height integer,
  sort_order integer not null default 0,
  include_in_report boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists project_photos_project_idx on public.project_photos(project_id, category, sort_order, taken_at);

-- ============ Dokumen project ============
create table if not exists public.project_documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null unique,
  doc_type text not null default 'other'
    check (doc_type in ('po','quotation','drawing','mtc','personnel','kemnaker','inspection','calculation','calibration','other')),
  title text not null,
  reference_no text,
  notes text,
  file_name text not null,
  mime_type text,
  size_bytes bigint,
  created_at timestamptz not null default now()
);
create index if not exists project_documents_project_idx on public.project_documents(project_id, doc_type);

-- ============ Laporan (satu per project) ============
create table if not exists public.project_reports (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references public.projects(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  doc_no text,
  revision text not null default '0',
  report_date date,
  reporting_period text,
  sections jsonb not null default '[]'::jsonb,
  placeholders jsonb not null default '[]'::jsonb,
  ai_notes jsonb not null default '[]'::jsonb,
  generated_by text,
  generated_at timestamptz,
  status text not null default 'draft' check (status in ('draft','final')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Untuk database yang sudah menjalankan versi awal file ini.
alter table public.project_reports add column if not exists ai_notes jsonb not null default '[]'::jsonb;

drop trigger if exists project_reports_set_updated_at on public.project_reports;
create trigger project_reports_set_updated_at
before update on public.project_reports
for each row execute function public.set_updated_at();

-- ============ RLS: pemilik project saja ============
-- Baris baru hanya boleh dibuat untuk project milik sendiri.
create or replace function public.owns_project(p_project_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (select 1 from public.projects p where p.id = p_project_id and p.owner_id = auth.uid());
$$;

do $$
declare t text;
begin
  foreach t in array array['project_photos','project_documents','project_reports'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "owner reads" on public.%I', t);
    execute format('create policy "owner reads" on public.%I for select using (owner_id = auth.uid())', t);
    execute format('drop policy if exists "owner inserts" on public.%I', t);
    execute format('create policy "owner inserts" on public.%I for insert with check (owner_id = auth.uid() and public.owns_project(project_id))', t);
    execute format('drop policy if exists "owner updates" on public.%I', t);
    execute format('create policy "owner updates" on public.%I for update using (owner_id = auth.uid()) with check (owner_id = auth.uid() and public.owns_project(project_id))', t);
    execute format('drop policy if exists "owner deletes" on public.%I', t);
    execute format('create policy "owner deletes" on public.%I for delete using (owner_id = auth.uid())', t);
  end loop;
end $$;

-- ============ Storage: bucket privat ============
-- File disimpan di <user_id>/<project_id>/<photos|documents>/<nama file>.
insert into storage.buckets (id, name, public, file_size_limit)
values ('project-files', 'project-files', false, 26214400)
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit;

drop policy if exists "project files: owner reads" on storage.objects;
create policy "project files: owner reads" on storage.objects
for select to authenticated
using (bucket_id = 'project-files' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "project files: owner uploads" on storage.objects;
create policy "project files: owner uploads" on storage.objects
for insert to authenticated
with check (bucket_id = 'project-files' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "project files: owner updates" on storage.objects;
create policy "project files: owner updates" on storage.objects
for update to authenticated
using (bucket_id = 'project-files' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "project files: owner deletes" on storage.objects;
create policy "project files: owner deletes" on storage.objects
for delete to authenticated
using (bucket_id = 'project-files' and (storage.foldername(name))[1] = auth.uid()::text);

-- Izin tabel untuk user yang login (RLS tetap membatasi ke data milik sendiri).
grant select, insert, update, delete on public.project_photos, public.project_documents, public.project_reports to authenticated;
grant execute on function public.owns_project(uuid) to authenticated;

-- Izin baca untuk script backup lokal (backup/backup.mjs memakai kunci secret / service_role)
grant usage on schema public to service_role;
grant select on public.project_types, public.projects, public.project_photos, public.project_documents, public.project_reports to service_role;
