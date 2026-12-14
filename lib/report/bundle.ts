import type { SupabaseClient } from "@supabase/supabase-js";
import { STORAGE_BUCKET } from "@/lib/labels";
import { REPORT_SECTIONS, SECTION_PHOTOS, normalizeSections } from "@/lib/report/sections";
import type { ProjectPhoto, ProjectReport, ProjectWithType, ReportSection } from "@/lib/types";

export type NumberedPhoto = ProjectPhoto & { label: string; url: string | null };
export type BundleSection = ReportSection & { no: string; photos: NumberedPhoto[] };

export type ReportBundle = {
  project: ProjectWithType;
  report: ProjectReport;
  sections: BundleSection[];
  cover: NumberedPhoto | null;
};

const ORDER: Record<string, number> = { before: 0, after: 1 };

// Bagian yang butuh dokumen jenis tertentu: kalau project tidak punya dokumennya, bagian itu tidak dimasukkan.
const NEEDS_DOC: Record<string, string[]> = {
  mtc: ["mtc"],
  personnel: ["personnel"],
  kemnaker: ["kemnaker"],
};
// Bagian yang butuh foto: kalau tidak ada foto di kategorinya, bagian tidak dimasukkan.
const NEEDS_PHOTO = new Set(["before_after", "workshop", "site"]);

// Buang bagian yang tidak punya isi di project ini, lalu nomori ulang berurutan.
// Rujukan "Section 04" di dalam teks ikut disesuaikan dengan nomor baru.
export function dropEmptySections(all: BundleSection[], docCount: number, docTypes: Set<string>): BundleSection[] {
  const keep = all.filter(s => {
    const needDocs = NEEDS_DOC[s.id];
    if (needDocs) return needDocs.some(t => docTypes.has(t));
    if (s.id === "supporting") return docCount > 0;
    if (NEEDS_PHOTO.has(s.id)) return s.photos.length > 0;
    return s.body.trim() !== "" || s.photos.length > 0;
  });
  const map = new Map<string, string>();
  keep.forEach((s, i) => map.set(s.no, String(i + 1).padStart(2, "0")));
  const dropRef = (text: string) => text.replace(/\s*\((?:refer|see) Sections? (\d{2})\)/gi, (m, n: string) => map.has(n) ? m : "");
  const fix = (text: string) => dropRef(text).replace(/(Sections? )(\d{2}(?:(?:, and |, | and | & )\d{2})*)/g,
    (_m, head: string, list: string) => head + list.replace(/\d{2}/g, n => map.get(n) ?? n));
  return keep.map(s => ({ ...s, no: map.get(s.no)!, body: fix(s.body) }));
}

// Kumpulkan laporan + foto bernomor (T-01, B-01, F-01, S-01) dalam urutan baku.
export async function loadReportBundle(supabase: SupabaseClient, projectId: string, signedUrls = true): Promise<ReportBundle | null> {
  const [{ data: project }, { data: report }, { data: photos }, { data: docs }] = await Promise.all([
    supabase.from("projects").select("*,project_types(name,code)").eq("id", projectId).maybeSingle(),
    supabase.from("project_reports").select("*").eq("project_id", projectId).maybeSingle(),
    supabase.from("project_photos").select("*").eq("project_id", projectId).eq("include_in_report", true)
      .order("sort_order").order("taken_at", { ascending: true, nullsFirst: false }),
    supabase.from("project_documents").select("doc_type").eq("project_id", projectId),
  ]);
  const docTypes = new Set((docs ?? []).map(d => d.doc_type as string));
  if (!project || !report) return null;
  const list = (photos ?? []) as ProjectPhoto[];

  const urls = new Map<string, string>();
  if (signedUrls && list.length) {
    const { data } = await supabase.storage.from(STORAGE_BUCKET).createSignedUrls(list.map(p => p.storage_path), 3600);
    for (const s of data ?? []) if (s.path && s.signedUrl) urls.set(s.path, s.signedUrl);
  }
  const withUrl = (p: ProjectPhoto, label: string): NumberedPhoto => ({ ...p, label, url: urls.get(p.storage_path) ?? null });

  const built = normalizeSections((report as ProjectReport).sections).map(s => {
    const meta = REPORT_SECTIONS.find(x => x.id === s.id)!;
    const cfg = SECTION_PHOTOS[meta.id];
    const own = cfg ? list.filter(p => cfg.categories.includes(p.category))
      .sort((a, b) => (ORDER[a.category] ?? 0) - (ORDER[b.category] ?? 0)) : [];
    const numbered = own.map((p, i) => withUrl(p, `${cfg!.prefix}-${String(i + 1).padStart(2, "0")}`));
    return { ...s, no: meta.no, photos: numbered };
  });

  const sections = dropEmptySections(built, docTypes.size, docTypes);

  // Sampul: foto kategori "Foto Sampul", atau foto lapangan/workshop terakhir.
  const coverSrc = list.find(p => p.category === "cover")
    ?? [...list].reverse().find(p => p.category === "site" || p.category === "after" || p.category === "workshop")
    ?? null;

  return {
    project: project as unknown as ProjectWithType,
    report: report as ProjectReport,
    sections,
    cover: coverSrc ? withUrl(coverSrc, "") : null,
  };
}

export const COMPANY = {
  name: "PT. Kei Hai Liffoku Engineering",
  office: "Main Office & Workshop: Pasirgombong, Cikarang Utara, Bekasi 17530",
  warehouse: "Warehouse: Ecospace Business Park, Telukjambe, Karawang Barat 41361",
};

export function reportDateLabel(d: string | null): string {
  return d ? new Date(`${d}T00:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }) : "[report date]";
}
