-- KEI HAI AI · Schema v5: daftar dokumen per jenis laporan (template).
-- Jalankan di Supabase SQL Editor. Aman dijalankan ulang.

alter table public.projects add column if not exists report_template text;

create table if not exists public.project_checklist_items (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.projects(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  item_key text not null,
  label text not null,
  hint text,
  doc_type text not null default 'other'
    check (doc_type in ('po','quotation','drawing','mtc','personnel','kemnaker','inspection','calculation','calibration','other')),
  required boolean not null default true,
  status text not null default 'pending' check (status in ('pending','na')),
  custom boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);
create unique index if not exists project_checklist_unique on public.project_checklist_items(project_id, item_key);
create index if not exists project_checklist_project_idx on public.project_checklist_items(project_id, sort_order);

alter table public.project_documents add column if not exists checklist_item_id uuid references public.project_checklist_items(id) on delete set null;

alter table public.project_checklist_items enable row level security;
drop policy if exists "owner reads" on public.project_checklist_items;
create policy "owner reads" on public.project_checklist_items for select using (owner_id = auth.uid());
drop policy if exists "owner inserts" on public.project_checklist_items;
create policy "owner inserts" on public.project_checklist_items for insert with check (owner_id = auth.uid() and public.owns_project(project_id));
drop policy if exists "owner updates" on public.project_checklist_items;
create policy "owner updates" on public.project_checklist_items for update using (owner_id = auth.uid()) with check (owner_id = auth.uid() and public.owns_project(project_id));
drop policy if exists "owner deletes" on public.project_checklist_items;
create policy "owner deletes" on public.project_checklist_items for delete using (owner_id = auth.uid());

grant select, insert, update, delete on public.project_checklist_items to authenticated;
grant select on public.project_checklist_items to service_role;

-- Status "done" (sudah siap) untuk mencentang item daftar secara manual.
alter table public.project_checklist_items drop constraint if exists project_checklist_items_status_check;
alter table public.project_checklist_items add constraint project_checklist_items_status_check check (status in ('pending','done','na'));
