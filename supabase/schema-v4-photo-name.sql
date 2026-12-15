-- Simpan nama file asli foto supaya hasil Pembaca Dokumen bisa dicocokkan.
-- Jalankan sekali di Supabase > SQL Editor. Foto lama tidak punya nama (kosong).
alter table public.project_photos add column if not exists original_name text;
