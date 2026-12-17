'use server';

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { DOCUMENT_TYPES, STORAGE_BUCKET, UUID_RE } from "@/lib/labels";
import { readerJson as geminiJson, type ReaderPart as GeminiPart } from "@/lib/ai/reader";

export type AutoFillResult = { ok: boolean; message?: string; reason?: string };

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
const isoDate = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : "");
const MAX_BYTES = 15 * 1024 * 1024;
const OK_MIME = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);

const DOC_PROMPT = (name: string) => `You are reading ONE document file for the project records of a fabrication company (PT. Kei Hai Liffoku Engineering, Indonesia). File name: ${name}. The document is attached.

Reply with ONLY one JSON object: {"doc_type": one of po|quotation|drawing|mtc|personnel|kemnaker|inspection|calculation|calibration|other, "title": string, "reference_no": string|null, "issuer": string|null, "issue_date": "YYYY-MM-DD"|null, "valid_until": "YYYY-MM-DD"|null, "person_name": string|null, "confidence": "high"|"medium"|"low", "notes": string|null}

Document types: po = customer purchase order; quotation = supplier quotation; drawing = technical drawing; mtc = material or mill test certificate; personnel = welder, operator, scaffolder or other K3 personnel certificate or licence; kemnaker = Kemnaker certificate for the equipment or tank itself; inspection = inspection, NDT, hydrotest or periodic inspection report; calculation = engineering calculation; calibration = instrument calibration certificate; other = anything else (for example JSEA, permits).
Rules:
- Every value must come from what is printed in the file. Copy numbers, names and dates character by character. If a value is not clearly legible or not present, use null. Never guess, complete or normalise a number.
- reference_no is the document's own main number (PO no., quotation no., drawing no., certificate no., licence no.). If the file holds several documents, use the first and say so in notes.
- Dates only if printed, converted to YYYY-MM-DD. valid_until only if a validity or expiry date is printed.
- title is the document's own title in its original language, at most 80 characters.
- notes: at most 140 characters, in Indonesian, about anything the reader should double-check. Otherwise null.`;

const PHOTO_PROMPT = (n: number) => `You are captioning ${n} construction and fabrication project photo(s) for a completion report of PT. Kei Hai Liffoku Engineering. The attached images are in order 1 to ${n}.

Reply with ONLY a JSON array with one object per photo: [{"n": 1, "caption_title": string, "caption_desc": string}]
Rules:
- caption_title: 1 to 4 words, Title Case, English, naming the process or subject (for example "Seam Welding").
- caption_desc: one English sentence of at most 20 words describing only what is visibly shown. Do not claim anyone is certified, and do not guess a date, place, size or material that is not legible.`;

async function authed() {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect("/login");
  return supabase;
}

async function toPart(supabase: Awaited<ReturnType<typeof createClient>>, path: string, mime: string): Promise<GeminiPart | null> {
  const dl = await supabase.storage.from(STORAGE_BUCKET).download(path);
  if (dl.error || !dl.data) return null;
  const buf = Buffer.from(await dl.data.arrayBuffer());
  if (buf.length > MAX_BYTES) return null;
  return { inline_data: { mime_type: mime, data: buf.toString("base64") } };
}

// Membaca satu dokumen dan mengisi jenis (jika "auto"), judul, nomor referensi, dan catatan.
export async function autoFillDocument(projectId: string, docId: string, setType: boolean): Promise<AutoFillResult> {
  const supabase = await authed();
  if (!UUID_RE.test(projectId) || !UUID_RE.test(docId)) return { ok: false, message: "ID tidak valid." };
  const { data: doc } = await supabase.from("project_documents").select("id,storage_path,file_name,mime_type,reference_no,notes").eq("id", docId).eq("project_id", projectId).maybeSingle();
  if (!doc) return { ok: false, message: "Dokumen tidak ditemukan." };
  const mime = (doc.mime_type as string | null) ?? "";
  if (!OK_MIME.has(mime)) return { ok: false, reason: "format", message: "Format ini belum bisa dibaca otomatis (hanya PDF dan gambar)." };
  const part = await toPart(supabase, doc.storage_path as string, mime);
  if (!part) return { ok: false, reason: "size", message: "File terlalu besar untuk dibaca otomatis (maks 15 MB)." };

  const r = await geminiJson([{ text: DOC_PROMPT(doc.file_name as string) }, part]);
  if (!r.ok) return { ok: false, reason: r.reason, message: r.message };
  const o = r.json as Record<string, unknown>;
  if (!o || typeof o !== "object" || Array.isArray(o)) return { ok: false, message: "Jawaban AI tidak terbaca." };

  const patch: Record<string, string> = {};
  const type = clip(o.doc_type, 20);
  if (setType && DOCUMENT_TYPES.some(t => t.value === type)) patch.doc_type = type;
  const title = clip(o.title, 200); if (title) patch.title = title;
  const ref = clip(o.reference_no, 120); if (ref && !doc.reference_no) patch.reference_no = ref;
  const notes = [
    clip(o.issuer, 120) && `Penerbit: ${clip(o.issuer, 120)}`,
    clip(o.person_name, 120) && `Pemegang: ${clip(o.person_name, 120)}`,
    isoDate(o.issue_date) && `Terbit: ${isoDate(o.issue_date)}`,
    isoDate(o.valid_until) && `Berlaku sampai: ${isoDate(o.valid_until)}`,
    clip(o.notes, 300),
    o.confidence !== "high" ? "Dibaca AI, mohon dicek ke dokumen asli." : "",
  ].filter(Boolean).join(" · ");
  if (notes && !doc.notes) patch.notes = notes.slice(0, 600);
  if (Object.keys(patch).length) {
    const { error } = await supabase.from("project_documents").update(patch).eq("id", docId).eq("project_id", projectId);
    if (error) return { ok: false, message: error.message };
  }
  revalidatePath(`/projects/${projectId}/documents`);
  revalidatePath(`/projects/${projectId}`);
  return { ok: true };
}

// Membaca sampai 4 foto sekaligus dan mengisi caption yang masih kosong.
export async function autoFillPhotos(projectId: string, photoIds: string[]): Promise<AutoFillResult> {
  const supabase = await authed();
  const ids = photoIds.filter(i => UUID_RE.test(i)).slice(0, 4);
  if (!UUID_RE.test(projectId) || !ids.length) return { ok: false, message: "ID tidak valid." };
  const { data: rows } = await supabase.from("project_photos").select("id,storage_path,caption_title,caption_desc").eq("project_id", projectId).in("id", ids);
  const byId = new Map((rows ?? []).map(r => [r.id as string, r]));
  const ordered = ids.map(i => byId.get(i)).filter((r): r is NonNullable<typeof r> => !!r);
  if (!ordered.length) return { ok: false, message: "Foto tidak ditemukan." };

  const parts: GeminiPart[] = [{ text: PHOTO_PROMPT(ordered.length) }];
  for (const r of ordered) {
    const ext = String(r.storage_path).split(".").pop()?.toLowerCase();
    const p = await toPart(supabase, r.storage_path as string, ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg");
    if (!p) return { ok: false, message: "Foto tidak bisa dibuka." };
    parts.push(p);
  }
  const res = await geminiJson(parts);
  if (!res.ok) return { ok: false, reason: res.reason, message: res.message };
  const arr = Array.isArray(res.json) ? (res.json as Record<string, unknown>[]) : null;
  if (!arr) return { ok: false, message: "Jawaban AI tidak terbaca." };

  for (let i = 0; i < ordered.length; i++) {
    const o = arr.find(x => x && Number(x.n) === i + 1) ?? arr[i];
    if (!o) continue;
    const patch: Record<string, string> = {};
    const t = clip(o.caption_title, 60), d = clip(o.caption_desc, 200);
    if (t && !ordered[i].caption_title) patch.caption_title = t;
    if (d && !ordered[i].caption_desc) patch.caption_desc = d;
    if (Object.keys(patch).length) await supabase.from("project_photos").update(patch).eq("id", ordered[i].id).eq("project_id", projectId);
  }
  revalidatePath(`/projects/${projectId}/photos`);
  return { ok: true };
}
