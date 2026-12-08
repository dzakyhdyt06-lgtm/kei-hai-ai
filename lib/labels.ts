import type { DocumentType, PhotoCategory } from "@/lib/types";

export const PHOTO_CATEGORIES: { value: PhotoCategory; label: string; hint: string }[] = [
  { value: "site", label: "Progres Lapangan", hint: "Pekerjaan / instalasi di site customer" },
  { value: "workshop", label: "Progres Workshop", hint: "Proses fabrikasi di workshop" },
  { value: "before", label: "Sebelum", hint: "Kondisi sebelum pekerjaan" },
  { value: "after", label: "Sesudah", hint: "Kondisi setelah pekerjaan" },
  { value: "tools", label: "Alat & Peralatan", hint: "Alat kerja, mesin, alat ukur" },
  { value: "cover", label: "Foto Sampul", hint: "Foto utama untuk sampul laporan" },
  { value: "other", label: "Lainnya", hint: "Tidak masuk bagian foto laporan" },
];

export function photoCategoryLabel(value: string): string {
  return PHOTO_CATEGORIES.find(c => c.value === value)?.label ?? value;
}

export const DOCUMENT_TYPES: { value: DocumentType; label: string }[] = [
  { value: "po", label: "Purchase Order (PO)" },
  { value: "quotation", label: "Quotation" },
  { value: "drawing", label: "Drawing / Gambar Teknik" },
  { value: "mtc", label: "Material Certificate (MTC)" },
  { value: "personnel", label: "Sertifikat Personel / Welder" },
  { value: "kemnaker", label: "Sertifikat Kemnaker" },
  { value: "inspection", label: "Laporan Inspeksi / NDT / Hydrotest" },
  { value: "calculation", label: "Perhitungan / Data Engineering" },
  { value: "calibration", label: "Sertifikat Kalibrasi" },
  { value: "other", label: "Dokumen Lain" },
];

export function documentTypeLabel(value: string): string {
  return DOCUMENT_TYPES.find(d => d.value === value)?.label ?? value;
}

export function formatBytes(bytes: number | null | undefined): string {
  if (!bytes) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const STORAGE_BUCKET = "project-files";
