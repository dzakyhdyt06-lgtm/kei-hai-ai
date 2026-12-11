import Anthropic from "@anthropic-ai/sdk";
import type { SupabaseClient } from "@supabase/supabase-js";
import { STORAGE_BUCKET, documentTypeLabel, photoCategoryLabel } from "@/lib/labels";
import { REPORT_SECTIONS, normalizeSections } from "@/lib/report/sections";
import type { ProjectDocument, ProjectPhoto, ProjectWithType, ReportSection } from "@/lib/types";

export const DEFAULT_MODEL = "claude-sonnet-5-5";
const MAX_PHOTOS = 20;
const MAX_PDFS = 6;
const MAX_PDF_BYTES = 15 * 1024 * 1024;
// Dokumen yang paling berguna dibaca langsung oleh AI, urut prioritas.
const PDF_PRIORITY = ["po", "quotation", "inspection", "drawing", "mtc", "personnel", "kemnaker", "calculation", "calibration", "other"];

export type AiProvider = "claude" | "gemini";
export const DEFAULT_GEMINI_MODEL = "gemini-flash-latest";

export function availableProviders(): AiProvider[] {
  const out: AiProvider[] = [];
  if (process.env.ANTHROPIC_API_KEY) out.push("claude");
  if (process.env.GEMINI_API_KEY) out.push("gemini");
  return out;
}

export function aiConfigured(): boolean {
  return availableProviders().length > 0;
}

export const PROVIDER_LABEL: Record<AiProvider, string> = { claude: "Claude", gemini: "Gemini (gratis)" };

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
01 overview: one lead sentence; table "| Project information | Details |" (Project / equipment; Customer / location; Purchase order / quotation; Drawing reference; Work period; Reported scope / status) using only supported rows; "## Scope of Work" with 1–2 short paragraphs and bullets using the PO's own item descriptions and quantities; "## Work Evidence Index" table "| Work package | Evidence | Status |" with Status one of Photographed, Record supplied, Certificate supplied, Partially evidenced, No evidence supplied.
02 quality: lead; table "| Verification item | Record reference | Recorded result |" only for records that exist (quote the record's wording); "## Completion Summary" factual paragraph incl. open items; "## Prepared and Reviewed" table "| Prepared by | Reviewed by | Customer acknowledgment |" with placeholders if names unknown. If no records exist, say so in a callout.
03 tools: table "| Equipment / tool | Purpose | Specification / ID | Record |" only for tools visible in photos or named in documents; ID only if legible, else "Not recorded".
04 mtc: register "| Certificate no. | Mill / issuer | Grade · heat no. · product/size | Used for |" or a callout "No material certificate was supplied for this report."
05 personnel: register "| Name | Qualification / process | Certificate no. · issuer | Validity |" or a callout that none was supplied.
06 kemnaker: register copying printed title, number, object, issue date, validity; or a callout that none was supplied.
07 supporting: register "| Appendix | Document type | Reference |" (A PO / approved quotation; B Drawings; C MTC (refer Section 04); D Inspection / NDT / hydrotest reports; E Calculations; F Personnel certificates (refer Section 05); G Kemnaker certificate (refer Section 06); H Other) listing only supplied documents, then a sentence that original documents are attached separately.
08 before_after: one short lead sentence; end with "> The comparison is visual only and is not a test or inspection result." If no before/after photos, a callout saying none were supplied.
09 workshop and 10 site: 1–2 sentences describing the documented process sequence (stages actually visible). If no photos, a callout saying none were supplied.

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
};

type Input = {
  provider?: AiProvider;
  supabase: SupabaseClient;
  project: ProjectWithType;
  photos: ProjectPhoto[];
  documents: ProjectDocument[];
};

const day = (d: string | null) => d ? new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" }) : null;

type RawOutput = {
  sections?: { id: string; body: string }[];
  reporting_period?: string | null;
  placeholders?: string[];
  notes_for_user?: string[];
  photo_captions?: GeneratedReport["captions"];
};

// Bagian pesan yang netral terhadap penyedia AI.
type Part =
  | { kind: "text"; text: string }
  | { kind: "file"; url: string; mime: string };

export async function generateReport(input: Input): Promise<GeneratedReport> {
  const providers = availableProviders();
  const provider = input.provider && providers.includes(input.provider) ? input.provider : providers[0];
  if (!provider) throw new Error("Belum ada kunci AI. Isi GEMINI_API_KEY (gratis) atau ANTHROPIC_API_KEY di environment.");
  // Gemini mengirim file sebagai base64 dalam satu request (maks. ±20 MB), jadi batasnya lebih kecil.
  const limits = provider === "gemini"
    ? { photos: 12, pdfs: 4, pdfBytes: 4 * 1024 * 1024 }
    : { photos: MAX_PHOTOS, pdfs: MAX_PDFS, pdfBytes: MAX_PDF_BYTES };
  const { parts, photos } = await buildParts(input, limits);
  const { out, model } = provider === "gemini" ? await runGemini(parts) : await runClaude(parts);

  const known = new Set(photos.map(p => p.id));
  return {
    sections: normalizeSections(out.sections),
    reportingPeriod: out.reporting_period ?? null,
    placeholders: Array.isArray(out.placeholders) ? out.placeholders.slice(0, 50) : [],
    notes: Array.isArray(out.notes_for_user) ? out.notes_for_user.slice(0, 20) : [],
    captions: (out.photo_captions ?? []).filter(c => c && known.has(c.photo_id)),
    model,
  };
}

async function buildParts({ supabase, project, photos, documents }: Input, limits: { photos: number; pdfs: number; pdfBytes: number }) {
  const reportPhotos = photos.filter(p => p.include_in_report && p.category !== "other").slice(0, limits.photos);
  const pdfs = documents
    .filter(d => (d.mime_type === "application/pdf" || /\.pdf$/i.test(d.file_name)) && (d.size_bytes ?? 0) <= limits.pdfBytes)
    .sort((a, b) => PDF_PRIORITY.indexOf(a.doc_type) - PDF_PRIORITY.indexOf(b.doc_type))
    .slice(0, limits.pdfs);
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
    user_notes: d.notes, attached_below_for_reading: pdfs.includes(d) || docImages.includes(d),
  }));
  const photoList = photos.filter(p => p.category !== "other").map(p => ({
    photo_id: p.id, category: photoCategoryLabel(p.category), taken: day(p.taken_at),
    has_gps: p.latitude != null, existing_title: p.caption_title, existing_description: p.caption_desc,
    shown_below: reportPhotos.includes(p), included_in_report: p.include_in_report,
  }));

  const parts: Part[] = [
    { kind: "text", text: `PROJECT DATA (entered by the user):\n${JSON.stringify(projectData, null, 2)}\n\nDOCUMENT REGISTER:\n${JSON.stringify(documentRegister, null, 2)}\n\nPHOTO LIST:\n${JSON.stringify(photoList, null, 2)}` },
  ];
  for (const d of pdfs) {
    const url = urls.get(d.storage_path);
    if (url) parts.push({ kind: "text", text: `Document: ${documentTypeLabel(d.doc_type)} — "${d.title}"${d.reference_no ? ` (ref ${d.reference_no})` : ""}` }, { kind: "file", url, mime: "application/pdf" });
  }
  for (const d of docImages) {
    const url = urls.get(d.storage_path);
    if (url) parts.push({ kind: "text", text: `Document image: ${documentTypeLabel(d.doc_type)} — "${d.title}"` }, { kind: "file", url, mime: d.mime_type || "image/jpeg" });
  }
  for (const p of reportPhotos) {
    const url = urls.get(p.storage_path);
    if (url) parts.push({ kind: "text", text: `Photo photo_id=${p.id} · category: ${photoCategoryLabel(p.category)} · taken: ${day(p.taken_at) ?? "unknown"}` }, { kind: "file", url, mime: "image/jpeg" });
  }
  return { parts, photos };
}

async function runClaude(parts: Part[]): Promise<{ out: RawOutput; model: string }> {
  const model = process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const content: Anthropic.ContentBlockParam[] = parts.map(p =>
    p.kind === "text" ? { type: "text", text: p.text }
      : p.mime === "application/pdf" ? { type: "document", source: { type: "url", url: p.url } }
      : { type: "image", source: { type: "url", url: p.url } });
  content.push({ type: "text", text: "Write all ten sections now with the write_report tool. Use only the facts above." });

  const response = await client.messages.create({
    model,
    max_tokens: 16000,
    system: SYSTEM,
    tools: [TOOL],
    tool_choice: { type: "tool", name: TOOL.name },
    messages: [{ role: "user", content }],
  });
  if (response.stop_reason === "max_tokens") throw new Error("Laporan terlalu panjang untuk sekali generate. Kurangi jumlah foto/dokumen lalu coba lagi.");
  const block = response.content.find(b => b.type === "tool_use");
  if (!block || block.type !== "tool_use") throw new Error("AI tidak mengembalikan laporan. Coba lagi.");
  return { out: block.input as RawOutput, model };
}

async function runGemini(parts: Part[]): Promise<{ out: RawOutput; model: string }> {
  const model = process.env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
  const geminiParts: Record<string, unknown>[] = [];
  let total = 0;
  for (const p of parts) {
    if (p.kind === "text") { geminiParts.push({ text: p.text }); continue; }
    const res = await fetch(p.url);
    if (!res.ok) continue;
    const buf = Buffer.from(await res.arrayBuffer());
    if (total + buf.length > 14 * 1024 * 1024) break; // jaga batas ukuran request Gemini
    total += buf.length;
    geminiParts.push({ inline_data: { mime_type: p.mime, data: buf.toString("base64") } });
  }
  geminiParts.push({ text: `Write all ten sections now. Use only the facts above. Reply with ONE JSON object only, matching this JSON Schema:\n${JSON.stringify(TOOL.input_schema)}` });

  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": process.env.GEMINI_API_KEY ?? "" },
    body: JSON.stringify({
      system_instruction: { parts: [{ text: SYSTEM }] },
      contents: [{ role: "user", parts: geminiParts }],
      generationConfig: { responseMimeType: "application/json", maxOutputTokens: 32768 },
    }),
  });
  const json = await res.json().catch(() => null) as {
    candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[];
    error?: { message?: string; status?: string };
  } | null;
  if (!res.ok) {
    const msg = json?.error?.message ?? `HTTP ${res.status}`;
    if (res.status === 429) throw new Error("Kuota gratis Gemini sedang habis. Tunggu sebentar lalu coba lagi.");
    throw new Error(`Gemini: ${msg}`);
  }
  const cand = json?.candidates?.[0];
  if (cand?.finishReason === "MAX_TOKENS") throw new Error("Laporan terlalu panjang untuk sekali generate. Kurangi jumlah foto/dokumen lalu coba lagi.");
  const text = (cand?.content?.parts ?? []).filter(x => !x.thought).map(x => x.text ?? "").join("").trim();
  const start = text.indexOf("{"), end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("Gemini tidak mengembalikan laporan. Coba lagi.");
  try {
    return { out: JSON.parse(text.slice(start, end + 1)) as RawOutput, model };
  } catch {
    throw new Error("Jawaban Gemini tidak terbaca. Coba lagi.");
  }
}
