'use server';

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { DOCUMENT_TYPES, STORAGE_BUCKET, UUID_RE } from "@/lib/labels";
import { AiError, toAiError, type ReaderPart } from "@/lib/ai/claudeClient";
import { officeToText, OFFICE_EXT } from "@/lib/ai/officeText";
import { analyzeDocument } from "@/lib/ai/services/documentAnalysisService";
import { generateCaptions } from "@/lib/ai/services/captionGenerationService";
import { runChecklistMatch } from "@/lib/checklist-match";

export type AutoFillResult = { ok: boolean; message?: string; reason?: string };

const clip = (v: unknown, n: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, n) : "");
const isoDate = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}$/.test(v.trim()) ? v.trim() : "");
const MAX_BYTES = 15 * 1024 * 1024;
const OK_MIME = new Set(["application/pdf", "image/jpeg", "image/png", "image/webp"]);

async function authed() {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect("/login");
  return supabase;
}

async function toPart(supabase: Awaited<ReturnType<typeof createClient>>, path: string, mime: string): Promise<ReaderPart | null> {
  const dl = await supabase.storage.from(STORAGE_BUCKET).download(path);
  if (dl.error || !dl.data) return null;
  const buf = Buffer.from(await dl.data.arrayBuffer());
  if (buf.length > MAX_BYTES) return null;
  const data = buf.toString("base64");
  return mime === "application/pdf" ? { pdf: { data } } : { image: { mime, data } };
}

// Membaca satu dokumen dan mengisi jenis (jika "auto"), judul, nomor referensi, dan catatan.
export async function autoFillDocument(projectId: string, docId: string, setType: boolean): Promise<AutoFillResult> {
  const supabase = await authed();
  if (!UUID_RE.test(projectId) || !UUID_RE.test(docId)) return { ok: false, message: "ID tidak valid." };
  const { data: doc } = await supabase.from("project_documents").select("id,storage_path,file_name,mime_type,reference_no,notes").eq("id", docId).eq("project_id", projectId).maybeSingle();
  if (!doc) return { ok: false, message: "Dokumen tidak ditemukan." };
  const mime = (doc.mime_type as string | null) ?? "";
  let part: ReaderPart | null;
  if (OFFICE_EXT.test(doc.file_name as string)) {
    const dl = await supabase.storage.from(STORAGE_BUCKET).download(doc.storage_path as string);
    if (dl.error || !dl.data) return { ok: false, message: "File tidak bisa dibuka." };
    const buf = new Uint8Array(await dl.data.arrayBuffer());
    if (buf.length > MAX_BYTES) return { ok: false, reason: "size", message: "File terlalu besar untuk dibaca otomatis (maks 15 MB)." };
    const t = officeToText(buf, doc.file_name as string);
    if (!t) return { ok: false, reason: "format", message: "Isi file Word/Excel tidak bisa dibaca (kosong, rusak, atau diberi password)." };
    part = { text: `EXTRACTED TEXT OF THE FILE:\n${t}` };
  } else {
    if (!OK_MIME.has(mime)) return { ok: false, reason: "format", message: "Format ini belum bisa dibaca otomatis (PDF, gambar, Word, dan Excel saja)." };
    part = await toPart(supabase, doc.storage_path as string, mime);
    if (!part) return { ok: false, reason: "size", message: "File terlalu besar untuk dibaca otomatis (maks 15 MB)." };
  }

  let o: Record<string, unknown>;
  try { o = (await analyzeDocument(doc.file_name as string, part)).data; }
  catch (e) { const err = e instanceof AiError ? e : toAiError(e); return { ok: false, reason: err.reason, message: err.message }; }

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
  // Cocokkan ke daftar dokumen jenis laporan (kalau ada). Kegagalan di sini tidak boleh menggagalkan pembacaan.
  try { await runChecklistMatch(supabase, projectId, [docId]); } catch { /* biarkan, bisa dicocokkan ulang dari tombol */ }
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

  const parts: ReaderPart[] = [];
  for (const r of ordered) {
    const ext = String(r.storage_path).split(".").pop()?.toLowerCase();
    const p = await toPart(supabase, r.storage_path as string, ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg");
    if (!p) return { ok: false, message: "Foto tidak bisa dibuka." };
    parts.push(p);
  }
  let arr: Record<string, unknown>[];
  try { arr = (await generateCaptions(parts)).items as unknown as Record<string, unknown>[]; }
  catch (e) { const err = e instanceof AiError ? e : toAiError(e); return { ok: false, reason: err.reason, message: err.message }; }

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
