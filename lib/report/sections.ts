import type { PhotoCategory, ReportSection } from "@/lib/types";

// Urutan baku Project Completion Report PT. Kei Hai Liffoku Engineering.
export const REPORT_SECTIONS = [
  { id: "overview", no: "01", title: "Project Overview and Scope of Work", guide: "Ringkasan pekerjaan, data project, lingkup kerja (item PO), dan indeks bukti." },
  { id: "quality", no: "02", title: "Quality and Completion Records", guide: "Inspeksi/tes yang tercatat, ringkasan penyelesaian, disiapkan & diperiksa oleh." },
  { id: "tools", no: "03", title: "Tools and Equipment Used", guide: "Daftar alat yang terlihat di foto atau disebut di dokumen." },
  { id: "mtc", no: "04", title: "Material Certificates (MTC)", guide: "Register sertifikat material." },
  { id: "personnel", no: "05", title: "Personnel Qualification Certificates", guide: "Register sertifikat welder / personel." },
  { id: "kemnaker", no: "06", title: "Kemnaker Tank Fabrication Certificate", guide: "Sertifikat Kemnaker, persis seperti tercetak." },
  { id: "supporting", no: "07", title: "Supporting Documents and Engineering Calculations", guide: "Register lampiran: PO, drawing, laporan inspeksi, perhitungan, kalibrasi." },
  { id: "before_after", no: "08", title: "Before and After Documentation", guide: "Perbandingan visual kondisi sebelum dan sesudah." },
  { id: "workshop", no: "09", title: "Workshop Fabrication Progress", guide: "Urutan proses fabrikasi di workshop." },
  { id: "site", no: "10", title: "Site Progress and Installation", guide: "Urutan pekerjaan di lokasi customer." },
] as const;

export type ReportSectionId = (typeof REPORT_SECTIONS)[number]["id"];

// Foto kategori mana yang otomatis masuk ke bagian mana, dan prefix nomornya.
export const SECTION_PHOTOS: Partial<Record<ReportSectionId, { categories: PhotoCategory[]; prefix: string }>> = {
  tools: { categories: ["tools"], prefix: "T" },
  before_after: { categories: ["before", "after"], prefix: "B" },
  workshop: { categories: ["workshop"], prefix: "F" },
  site: { categories: ["site"], prefix: "S" },
};

export function blankSections(): ReportSection[] {
  return REPORT_SECTIONS.map(s => ({ id: s.id, title: s.title, body: "" }));
}

// Lengkapi/urutkan ulang bagian laporan agar selalu 10 bagian dalam urutan baku.
export function normalizeSections(input: unknown): ReportSection[] {
  const list = Array.isArray(input) ? input as Partial<ReportSection>[] : [];
  return REPORT_SECTIONS.map(s => {
    const found = list.find(x => x?.id === s.id);
    return { id: s.id, title: s.title, body: typeof found?.body === "string" ? found.body : "" };
  });
}
