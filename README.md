# Kei Hai AI — Versi 2

Aplikasi PWA pribadi untuk mengelola project PT. Kei Hai Liffoku Engineering: dokumentasi foto lapangan dengan GPS, dokumen project, dan **Project Completion Report** yang disusun AI lalu diunduh sebagai Word atau PDF.

## Fitur
- Login, logout, lupa password / reset password lewat email (Supabase Auth)
- Dashboard ringkasan project
- Project: buat, lihat, edit, ubah status, arsipkan; cari dan filter (status, jenis)
- **Foto**: ambil langsung dari kamera HP atau galeri, otomatis diperkecil (maks. 2000 px), waktu dan GPS dibaca dari EXIF foto atau dari lokasi HP; dikelompokkan per kategori (Workshop, Lapangan, Sebelum/Sesudah, Alat, Sampul); caption bisa diedit
- **Dokumen**: upload PO, quotation, drawing, MTC, sertifikat welder, Kemnaker, laporan inspeksi, perhitungan, kalibrasi (maks. 25 MB per file); unduh, edit, hapus
- **Laporan AI** (Claude): membaca data project, foto, dan PDF, lalu menulis 10 bagian laporan format Keihai dalam bahasa Inggris teknis. Data yang tidak ada di file ditandai `[placeholder]`, tidak dikarang. Caption foto kosong diisi otomatis.
- Editor laporan per bagian, simpan draft/final
- **Download Word (.docx)** dengan header logo Keihai, footer alamat, nomor halaman, daftar isi, dan foto bernomor (T-/B-/F-/S-)
- **Cetak / Simpan PDF** dari browser (A4)
- PWA: bisa di-install ke HP/desktop, ikon aplikasi, halaman offline
- Halaman loading, error, dan 404; menu Settings
- Keamanan: RLS di semua tabel, bucket storage privat per user

## 1. Persiapan Supabase
1. Buat project di https://supabase.com.
2. Buka **SQL Editor**, jalankan seluruh isi `supabase/schema-v1.sql`, lalu seluruh isi `supabase/schema-v2.sql` (urutan ini wajib). Keduanya aman dijalankan ulang.
3. **Authentication → Providers → Email**: aktifkan Email.
4. Buat akun owner lewat **Authentication → Users → Add user**, lalu matikan public sign-ups.
5. **Authentication → URL Configuration**: isi **Site URL** dengan alamat aplikasi, lalu tambahkan ke **Redirect URLs**:
   - `http://localhost:3000/auth/callback`
   - `https://DOMAIN-ANDA/auth/callback` (setelah deploy)
6. Ambil Project URL dan anon/publishable key dari **Project Settings → API**.

## 2. API key AI (untuk Laporan AI)
1. Buat API key di https://console.anthropic.com (perlu saldo/billing).
2. Isi kunci AI (salah satu atau dua-duanya):
   - `GEMINI_API_KEY` — gratis dari https://aistudio.google.com/apikey. Model default `gemini-flash-latest`, bisa diganti lewat `GEMINI_MODEL`.
   - `ANTHROPIC_API_KEY` — berbayar. Model default `claude-sonnet-5-5`, bisa diganti lewat `ANTHROPIC_MODEL`.
   Kalau dua-duanya diisi, halaman Laporan menampilkan tombol untuk masing-masing.
Tanpa key ini aplikasi tetap jalan; laporan bisa dibuat dari template kosong dan diisi manual.

## 3. Konfigurasi lokal
```bash
cp .env.example .env.local
```
Isi semua nilai di `.env.local`.

## 4. Jalankan
```bash
npm install
npm run dev
```
Buka http://localhost:3000.

## 5. Deploy (Vercel)
Project ini sudah terhubung ke Vercel: setiap push ke branch `main` di GitHub otomatis di-deploy ulang.

1. Upload project ke GitHub (file `.env.local` jangan ikut, sudah ada di `.gitignore`).
2. Di https://vercel.com → **Add New Project** → pilih repo.
3. Isi Environment Variables yang sama dengan `.env.local` (`NEXT_PUBLIC_SITE_URL` diisi alamat Vercel Anda).
4. Deploy, lalu tambahkan `https://DOMAIN-ANDA/auth/callback` di Redirect URLs Supabase.
Generate laporan AI butuh 30–90 detik; di Vercel paket Hobby batas waktu fungsi sudah cukup (aplikasi meminta maks. 180 detik).

## 6. Pasang sebagai aplikasi
- Android Chrome: buka situs → menu ⋮ → **Install app**.
- iPhone Safari: Share → **Add to Home Screen**.
- Desktop Chrome/Edge: ikon install di address bar.
Fitur kamera dan GPS butuh HTTPS (setelah deploy) atau `localhost`.

## Struktur folder
- `app/` halaman, server actions, route API (`app/api/.../report/docx`)
- `components/` komponen UI (uploader foto/dokumen, tab project, dll.)
- `lib/report/` pembuat laporan: prompt AI, export Word, format teks
- `lib/supabase/` klien Supabase
- `supabase/` skema database, RLS, dan storage
- `public/` ikon PWA, logo Keihai, service worker

## Keamanan
- Jangan memasukkan service-role key atau `ANTHROPIC_API_KEY` / `GEMINI_API_KEY` ke variabel `NEXT_PUBLIC_`.
- Semua tabel memakai RLS; file disimpan di bucket privat `project-files/<user_id>/...` dan hanya bisa dibuka lewat link bertanda tangan (berlaku 1 jam).
- Laporan AI wajib diperiksa manusia sebelum dikirim ke customer.
