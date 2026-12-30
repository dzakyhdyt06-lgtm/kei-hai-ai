import type Anthropic from "@anthropic-ai/sdk";
import { officeToText, OFFICE_EXT } from "@/lib/ai/officeText";
import { AiError, claudeConfigured, claudeMessage, claudeModel, DEFAULT_MODEL, toAiError, type Usage } from "@/lib/ai/claudeClient";
import type { SupabaseClient } from "@supabase/supabase-js";
import { STORAGE_BUCKET, documentTypeLabel, photoCategoryLabel } from "@/lib/labels";
import { REPORT_SECTIONS, normalizeSections } from "@/lib/report/sections";
import type { ProjectDocument, ProjectPhoto, ProjectWithType, ReportSection } from "@/lib/types";

export { DEFAULT_MODEL };
const MAX_PHOTOS = 20;
const MAX_PDFS = 6;
const MAX_PDF_BYTES = 15 * 1024 * 1024;
// Yang dikirim utuh ke penulis laporan dibatasi supaya permintaan tidak ditolak (ukuran dan jumlah halaman). Isi dokumen lain sudah ada di daftar dokumen dari hasil bacaan sebelumnya.
const MAX_SEND_PDF_BYTES = 6 * 1024 * 1024;
const MAX_SEND_TOTAL_BYTES = 14 * 1024 * 1024;
// Dokumen yang paling berguna dibaca langsung oleh AI, urut prioritas.
const PDF_PRIORITY = ["po", "quotation", "inspection", "drawing", "mtc", "personnel", "kemnaker", "calculation", "calibration", "other"];

export function aiConfigured(): boolean {
  return claudeConfigured();
}

const SYSTEM = `You write customer-ready Project Completion Reports for PT. Kei Hai Liffoku Engineering (Keihai), an Indonesian fabrication, forklift and field-service company.

NON-NEGOTIABLE INTEGRITY RULES
1. Every fact (names, numbers, dates, grades, heat numbers, quantities, results, validity) must come from the supplied project data, documents or photos. Never invent, estimate, round or use "typical" values.
2. Never state inspection results, test pass/fail, compliance, acceptance, handover or customer approval unless a supplied record shows it. Photos show visible condition only.
3. Unknown required facts become visible [bracketed placeholders], e.g. [assigned document no.], [Name / title], [actual completion date]. List every placeholder you used.
4. Keep internal pricing, costs and margins out of the report.
5. Keep original document titles, numbers and names exactly as printed (Indonesian titles may stay Indonesian, optionally with an English gloss).

LANGUAGE
Formal, concise British/International technical English, third person or passive voice, past tense for completed work. Dates like "12 November 2026". SI units with a space ("6 mm"). No marketing language or praise.

FORMAT OF EACH SECTION BODY (plain text the user will edit):
- Paragraphs separated by a blank line.
- "## Subheading" for subheadings.
- "- item" for bullet lists.
- Tables as pipe rows; the first row is the header: "| Column A | Column B |".
- "> note" for a callout.
Do not repeat the section title. Do not number photos; photos are inserted automatically after the body of sections 03, 08, 09 and 10.

SECTION CONTENT
If the project has no evidence for a section, leave that section body empty. Empty sections are dropped from the final report; never write "none supplied" filler.
01 overview: one lead sentence; table "| Project information | Details |" (Project / equipment; Customer / location; Purchase order / quotation; Drawing reference; Work period; Reported scope / status) using only supported rows; "## Scope of Work" with 1–2 short paragraphs and bullets using the PO's own item descriptions and quantities; "## Work Evidence Index" table "| Work package | Evidence | Status |" with Status one of Photographed, Record supplied, Certificate supplied, Partially evidenced, No evidence supplied.
02 quality: lead; table "| Verification item | Record reference | Recorded result |" only for records that exist (quote the record's wording); "## Completion Summary" factual paragraph incl. open items; "## Prepared and Reviewed" table "| Prepared by | Reviewed by | Customer acknowledgment |" with placeholders if names unknown. If no records exist, say so in a callout.
03 tools: table "| Equipment / tool | Purpose | Specification / ID | Record |" only for tools visible in photos or named in documents; ID only if legible, else "Not recorded".
04 mtc: register "| Certificate no. | Mill / issuer | Grade · heat no. · product/size | Used for |" or leave the body EMPTY if no material certificate was supplied (the section is then left out of the report).
05 personnel: register "| Name | Qualification / process | Certificate no. · issuer | Validity |" or leave the body EMPTY if none was supplied (the section is then left out).
06 kemnaker: register copying printed title, number, object, issue date, validity; or leave the body EMPTY if none was supplied (the section is then left out).
07 supporting: register "| Appendix | Document type | Reference |" (A PO / approved quotation; B Drawings; C MTC (refer Section 04); D Inspection / NDT / hydrotest reports; E Calculations; F Personnel certificates (refer Section 05); G Kemnaker certificate (refer Section 06); H Other) listing only supplied documents, then a sentence that original documents are attached separately.
08 before_after: one short lead sentence; end with "> The comparison is visual only and is not a test or inspection result." If there are no before/after photos, leave the body EMPTY (the section is left out).
09 workshop and 10 site: 1–2 sentences describing the documented process sequence (stages actually visible). If there are no photos, leave the body EMPTY (the section is left out).

PHOTO CAPTIONS
For each photo you were shown, give a title (1–4 words, Title Case, process/subject, e.g. "Shell Fit-up") and one description sentence (≤ 20 words) of what is visibly shown. Tag/size/material only if legible or documented. Do not claim a person is a certified welder.`;

const TOOL: Anthropic.Tool = {
  name: "write_report",
  description: "Return the complete Project Completion Report content.",
  input_schema: {
    type: "object",
    properties: {
      reporting_period: { type: ["string", "null"], description: "e.g. 'October – November 2026', only if supported by dates; else null" },
      sections: {
        type: "array",
        items: {
          type: "object",
          properties: {
            id: { type: "string", enum: REPORT_SECTIONS.map(s => s.id) },
            body: { type: "string" },
          },
          required: ["id", "body"],
        },
      },
      photo_captions: {
        type: "array",
        items: {
          type: "object",
          properties: {
            photo_id: { type: "string" },
            title: { type: "string" },
            description: { type: "string" }
          },
          required: ["photo_id", "title", "description"],
        },
      },
      placeholders: { type: "array", items: { type: "string" }, description: "Every [placeholder] used" },
      notes_for_user: { type: "array", items: { type: "string" }, description: "Gaps, contradictions or scope discrepancies the user must check (in Indonesian)" },
    },
    required: ["sections", "photo_captions", "placeholders"],
  },
};

export type GeneratedReport = {
  sections: ReportSection[];
  reportingPeriod: string | null;
  placeholders: string[];
  notes: string[];
  captions: { photo_id: string; title: string; description: string}[];
  model: string;
  usage: Usage;
};

type Input = {
  supabase: SupabaseClient;
  project: ProjectWithType;
  photos: ProjectPhoto[];
  documents: ProjectDocument[];
};

const day = (d: string | null) => d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }) : null;

export async function generateReport({ supabase, project, photos, documents }: Input): Promise<GeneratedReport> {
  if (!claudeConfigured()) throw new Error("ANTHROPIC_API_KEY belum diatur di environment.");
  const model = claudeModel();

  // Foto yang sudah punya caption (dibaca Haiku saat upload) tidak dikirim ulang sebagai gambar ke Sonnet, supaya hemat.
  const reportPhotos = photos.filter(p => p.include_in_report && p.category !== "other" && !(p.caption_title && p.caption_desc)).slice(0, MAX_PHOTOS);
  const pdfs = documents
    .filter(d => (d.mime_type === "application/pdf" || /\.pdf$/i.test(d.file_name)) && (d.size_bytes ?? 0) <= MAX_SEND_PDF_BYTES)
    .sort((a, b) => PDF_PRIORITY.indexOf(a.doc_type) - PDF_PRIORITY.indexOf(b.doc_type))
    .slice(0, MAX_PDFS)
    .reduce<ProjectDocument[]>((acc, d) => (acc.reduce((n, x) => n + (x.size_bytes ?? 0), 0) + (d.size_bytes ?? 0) <= MAX_SEND_TOTAL_BYTES ? [...acc, d] : acc), []);
  const docImages = documents.filter(d => /^image\/(jpeg|png|webp|gif)$/.test(d.mime_type ?? "")).slice(0, 4);

  const sign = async (paths: string[]) => {
    if (!paths.length) return new Map<string, string>();
    const { data } = await supabase.storage.from(STORAGE_BUCKET).createSignedUrls(paths, 900);
    return new Map((data ?? []).filter(s => s.signedUrl).map(s => [s.path ?? "", s.signedUrl]));
  };
  const urls = await sign([...reportPhotos, ...pdfs, ...docImages].map(x => x.storage_path));

  const projectData = {
    project_name: project.name,
    project_type: project.project_types?.name ?? null,
    customer: project.customer_name,
    site_name: project.site_name,
    site_address: project.site_address,
    purchase_order_no: project.purchase_order_no,
    quotation_no: project.quotation_no,
    start_date: day(project.start_date),
    target_end_date: day(project.target_end_date),
    actual_end_date: day(project.actual_end_date),
    status: project.status,
    description: project.description,
  };
  const documentRegister = documents.map(d => ({
    type: documentTypeLabel(d.doc_type), title: d.title, reference_no: d.reference_no, file_name: d.file_name,
    user_notes: d.notes, attached_below_for_reading: pdfs.includes(d) || docImages.includes(d) || OFFICE_EXT.test(d.file_name),
  }));
  const photoList = photos.filter(p => p.category !== "other").map(p => ({
    photo_id: p.id, category: photoCategoryLabel(p.category), taken: day(p.taken_at),
    has_gps: p.latitude != null, existing_title: p.caption_title, existing_description: p.caption_desc,
    shown_below: reportPhotos.includes(p), caption_already_written: Boolean(p.caption_title && p.caption_desc), included_in_report: p.include_in_report,
  }));

  // Daftar dokumen yang harus disiapkan (template jenis laporan). Tabel ini ada setelah schema-v5 dijalankan.
  const { data: checklistRows } = await supabase.from("project_checklist_items").select("id,label,required,status").eq("project_id", project.id).order("sort_order");
  const checklist = (checklistRows ?? []).map(i => ({
    document: i.label as string, required: Boolean(i.required),
    status: i.status === "na" ? "not applicable" : documents.some(d => d.checklist_item_id === i.id) ? "provided" : "not yet provided",
  }));

  const content: Anthropic.ContentBlockParam[] = [
    { type: "text", text: `PROJECT DATA (entered by the user):\n${JSON.stringify(projectData, null, 2)}\n\nDOCUMENT REGISTER:\n${JSON.stringify(documentRegister, null, 2)}\n\nPHOTO LIST:\n${JSON.stringify(photoList, null, 2)}${checklist.length ? `\n\nREQUIRED DOCUMENT CHECKLIST (what the user planned to prepare for this report type):\n${JSON.stringify(checklist, null, 2)}` : ""}` },
  ];
  const docStart = content.length;
  for (const d of pdfs) {
    const url = urls.get(d.storage_path);
    if (url) content.push({ type: "text", text: `Document: ${documentTypeLabel(d.doc_type)} — "${d.title}"${d.reference_no ? ` (ref ${d.reference_no})` : ""}` }, { type: "document", source: { type: "url", url } });
  }
  for (const d of docImages) {
    const url = urls.get(d.storage_path);
    if (url) content.push({ type: "text", text: `Document image: ${documentTypeLabel(d.doc_type)} — "${d.title}"` }, { type: "image", source: { type: "url", url } });
  }
  const docEnd = content.length;
  for (const p of reportPhotos) {
    const url = urls.get(p.storage_path);
    if (url) content.push({ type: "text", text: `Photo photo_id=${p.id} · category: ${photoCategoryLabel(p.category)} · taken: ${day(p.taken_at) ?? "unknown"}` }, { type: "image", source: { type: "url", url } });
  }
  for (const d of documents.filter(d => OFFICE_EXT.test(d.file_name) && (d.size_bytes ?? 0) <= MAX_PDF_BYTES).slice(0, 4)) {
    const dl = await supabase.storage.from(STORAGE_BUCKET).download(d.storage_path);
    const t = dl.data ? officeToText(new Uint8Array(await dl.data.arrayBuffer()), d.file_name) : null;
    if (t) content.push({ type: "text", text: `Document (text extracted from ${d.file_name}): ${documentTypeLabel(d.doc_type)} — "${d.title}"\n${t.slice(0, 20_000)}` });
  }
  content.push({ type: "text", text: `Write all ten sections now with the write_report tool. Use only the facts above.${checklist.some(c => c.required && c.status === "not yet provided") ? " List every required checklist document that is not yet provided in notes_for_user, and do not invent its content." : ""}` });

  const send = (blocks: Anthropic.ContentBlockParam[]) => claudeMessage({
    model,
    max_tokens: 16000,
    system: SYSTEM,
    tools: [TOOL],
    tool_choice: { type: "tool", name: TOOL.name },
    messages: [{ role: "user", content: blocks }],
  }, { timeoutMs: 170_000, attempts: 2 });
  let sent;
  try { sent = await send(content); }
  catch (e) {
    // Ditolak (400): biasanya PDF/gambar dokumen terlalu besar atau terlalu banyak halaman. Coba lagi tanpa lampiran dokumen utuh.
    const err = e instanceof AiError ? e : toAiError(e);
    if (err.status !== 400 || err.reason === "credit" || docEnd === docStart) throw e;
    const noDocs = [...content.slice(0, docStart), ...content.slice(docEnd)];
    try { sent = await send(noDocs); }
    catch (e2) {
      // Masih ditolak: kirim teks saja (tanpa gambar) supaya laporan tetap jadi dari data dan hasil bacaan sebelumnya.
      const err2 = e2 instanceof AiError ? e2 : toAiError(e2);
      if (err2.status !== 400 || err2.reason === "credit") throw e2;
      sent = await send(noDocs.filter(b => b.type === "text"));
    }
  }
  const { message: response, usage } = sent;

  const block = response.content.find(b => b.type === "tool_use");
  if (!block || block.type !== "tool_use") throw new Error("AI tidak mengembalikan laporan. Coba lagi.");
  const out = block.input as {
    sections?: { id: string; body: string }[];
    reporting_period?: string | null;
    placeholders?: string[];
    notes_for_user?: string[];
    photo_captions?: GeneratedReport["captions"];
  };
  if (response.stop_reason === "max_tokens") throw new Error("Laporan terlalu panjang untuk sekali generate. Kurangi jumlah foto/dokumen lalu coba lagi.");

  const known = new Set(photos.map(p => p.id));
  return {
    sections: normalizeSections(out.sections),
    reportingPeriod: out.reporting_period ?? null,
    placeholders: Array.isArray(out.placeholders) ? out.placeholders.slice(0, 50) : [],
    notes: Array.isArray(out.notes_for_user) ? out.notes_for_user.slice(0, 20) : [],
    captions: (out.photo_captions ?? []).filter(c => known.has(c.photo_id)),
    model,
    usage,
  };
}
