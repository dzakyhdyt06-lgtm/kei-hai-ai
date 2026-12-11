'use server';

import { createClient } from "@/lib/supabase/server";
import { STORAGE_BUCKET, UUID_RE, documentTypeLabel, photoCategoryLabel } from "@/lib/labels";
import type { ProjectDocument, ProjectPhoto, ProjectReport, ProjectWithType } from "@/lib/types";

export type ExportFile = { path: string; url: string };
export type ExportManifest = {
  zipName: string;
  files: ExportFile[];          // file yang diunduh browser langsung dari Supabase
  texts: { path: string; content: string }[]; // file teks yang dibuat di sini
};

const slug = (s: string, max = 60) =>
  s.normalize("NFKD").replace(/[^\w\s.-]/g, "").trim().replace(/\s+/g, "-").slice(0, max) || "file";

const PHOTO_FOLDER: Record<string, string> = {
  cover: "1-sampul", tools: "2-alat", before: "3-sebelum", after: "4-sesudah",
  workshop: "5-workshop", site: "6-lapangan", other: "7-lainnya",
};

const csvCell = (v: unknown) => {
  const s = v == null ? "" : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const jkt = (v: string | null) =>
  v ? new Date(v).toLocaleString("sv-SE", { timeZone: "Asia/Jakarta" }).slice(0, 16) : "";

// Siapkan isi paket ZIP "Export untuk Claude". File besar tidak lewat server
// (batas Vercel 4,5 MB): browser mengunduhnya lewat signed URL lalu meng-ZIP sendiri.
export async function getExportManifest(projectId: string): Promise<ExportManifest> {
  if (!UUID_RE.test(projectId)) throw new Error("ID project tidak valid");
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Sesi habis, silakan login ulang");

  const [{ data: proj }, { data: photos }, { data: docs }, { data: report }] = await Promise.all([
    supabase.from("projects").select("*,project_types(name,code)").eq("id", projectId).maybeSingle(),
    supabase.from("project_photos").select("*").eq("project_id", projectId)
      .order("sort_order").order("taken_at", { ascending: true, nullsFirst: false }),
    supabase.from("project_documents").select("*").eq("project_id", projectId).order("created_at"),
    supabase.from("project_reports").select("doc_no,revision,report_date,reporting_period").eq("project_id", projectId).maybeSingle(),
  ]);
  if (!proj) throw new Error("Project tidak ditemukan");
  const p = proj as unknown as ProjectWithType;
  const photoList = (photos ?? []) as ProjectPhoto[];
  const docList = (docs ?? []) as ProjectDocument[];
  const rep = report as Pick<ProjectReport, "doc_no" | "revision" | "report_date" | "reporting_period"> | null;

  const allPaths = [...photoList.map(x => x.storage_path), ...docList.map(x => x.storage_path)];
  const urls = new Map<string, string>();
  if (allPaths.length) {
    const { data, error } = await supabase.storage.from(STORAGE_BUCKET).createSignedUrls(allPaths, 1800);
    if (error) throw new Error(error.message);
    for (const s of data ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }

  const files: ExportFile[] = [];
  const used = new Set<string>();
  const unique = (path: string) => {
    let out = path, i = 2;
    while (used.has(out)) out = path.replace(/(\.[^./]+)?$/, m => `_${i++}${m}`);
    used.add(out);
    return out;
  };

  // Foto
  const counters: Record<string, number> = {};
  const photoRows = [["file", "kategori", "judul", "keterangan", "waktu_ambil_WIB", "latitude", "longitude", "akurasi_m", "masuk_laporan"]];
  for (const ph of photoList) {
    const folder = PHOTO_FOLDER[ph.category] ?? "7-lainnya";
    const n = (counters[folder] = (counters[folder] ?? 0) + 1);
    const ext = (ph.storage_path.match(/\.[a-z0-9]+$/i)?.[0] ?? ".jpg").toLowerCase();
    const when = ph.taken_at ? jkt(ph.taken_at).replace(/[-:]/g, "").replace(" ", "_") : "tanpa-waktu";
    const title = ph.caption_title ? `_${slug(ph.caption_title, 40)}` : "";
    const path = unique(`foto/${folder}/${String(n).padStart(2, "0")}_${when}${title}${ext}`);
    const url = urls.get(ph.storage_path);
    if (url) files.push({ path, url });
    photoRows.push([path, photoCategoryLabel(ph.category), ph.caption_title ?? "", ph.caption_desc ?? "",
      jkt(ph.taken_at), ph.latitude ?? "", ph.longitude ?? "", ph.accuracy_m ?? "", ph.include_in_report ? "ya" : "tidak"]
      .map(String));
  }

  // Dokumen
  const docRows = [["file", "jenis", "judul", "nomor_referensi", "catatan"]];
  for (const d of docList) {
    const ext = d.file_name.match(/\.[a-z0-9]+$/i)?.[0] ?? "";
    const base = slug(d.file_name.replace(/\.[a-z0-9]+$/i, ""), 70);
    const path = unique(`dokumen/${d.doc_type}/${base}${ext.toLowerCase()}`);
    const url = urls.get(d.storage_path);
    if (url) files.push({ path, url });
    docRows.push([path, documentTypeLabel(d.doc_type), d.title, d.reference_no ?? "", d.notes ?? ""]);
  }

  const dt = (v: string | null) => v ? new Date(`${v}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" }) : "—";
  const info = [
    `# Data Project: ${p.name}`,
    "",
    `- Customer: ${p.customer_name || "—"}`,
    `- Jenis project: ${p.project_types?.name || "—"}`,
    `- Lokasi / plant: ${p.site_name || "—"}`,
    `- Alamat site: ${p.site_address || "—"}`,
    `- No. PO: ${p.purchase_order_no || "—"}`,
    `- No. Quotation: ${p.quotation_no || "—"}`,
    `- Tanggal mulai: ${dt(p.start_date)}`,
    `- Target selesai: ${dt(p.target_end_date)}`,
    `- Selesai aktual: ${dt(p.actual_end_date)}`,
    `- Status di aplikasi: ${p.status}`,
    `- Document No. laporan: ${rep?.doc_no || "[belum ditentukan]"}`,
    `- Revisi: ${rep?.revision || "0"}`,
    `- Tanggal laporan: ${dt(rep?.report_date ?? null)}`,
    `- Periode laporan: ${rep?.reporting_period || "—"}`,
    "",
    "## Deskripsi pekerjaan",
    p.description || "—",
    "",
    `## Isi paket`,
    `- ${photoList.length} foto di folder foto/ (rincian waktu, GPS, dan keterangan di foto/daftar-foto.csv)`,
    `- ${docList.length} dokumen di folder dokumen/ (rincian di dokumen/daftar-dokumen.csv)`,
    "",
    "Foto sudah dikompres aplikasi (sisi terpanjang maks. 2000 px). Waktu dan GPS diambil dari EXIF/HP saat upload dan dicatat di CSV.",
  ].join("\n");

  const prompt = [
    "BACA DULU — untuk Claude",
    "",
    "Gunakan skill keihai-project-report untuk membuat Project Completion Report PT. Kei Hai Liffoku Engineering dari paket ini.",
    "",
    "- Data project ada di data-project.md.",
    "- Kategori foto dari aplikasi (folder foto/1-sampul ... 7-lainnya) adalah usulan lapangan; tetap periksa setiap foto.",
    "- Waktu ambil & GPS tiap foto ada di foto/daftar-foto.csv. Foto dengan masuk_laporan = tidak sebaiknya tidak dipakai.",
    "- Dokumen dikelompokkan per jenis di folder dokumen/ (po, quotation, drawing, mtc, personnel, kemnaker, inspection, calculation, calibration, other).",
    "- Fakta yang tidak ada di file biarkan sebagai [placeholder] dan tanyakan ke saya.",
    "",
    "Output: Word (.docx) dan PDF.",
  ].join("\n");

  const date = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Jakarta" });
  return {
    zipName: `${slug(p.name, 50)}_untuk-Claude_${date}.zip`,
    files,
    texts: [
      { path: "00_BACA-DULU.txt", content: prompt },
      { path: "data-project.md", content: info },
      { path: "foto/daftar-foto.csv", content: "﻿" + photoRows.map(r => r.map(csvCell).join(",")).join("\n") },
      { path: "dokumen/daftar-dokumen.csv", content: "﻿" + docRows.map(r => r.map(csvCell).join(",")).join("\n") },
    ],
  };
}
