'use server';

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { DOCUMENT_TYPES, PHOTO_CATEGORIES, UUID_RE } from "@/lib/labels";

type Rec = Record<string, unknown>;
const str = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
const key = (v: unknown) => (typeof v === "string" ? v.trim().toLowerCase() : "");
const list = (v: unknown): Rec[] => (Array.isArray(v) ? v.slice(0, 500).filter((x): x is Rec => !!x && typeof x === "object") : []);

export type ImportResult = {
  ok: boolean;
  error?: string;
  docs: number;
  photos: number;
  skippedUnverified: number;
  unmatchedDocs: string[];
  unmatchedPhotos: string[];
};

// Mencocokkan hasil Pembaca Dokumen (JSON) dengan berkas project berdasarkan nama file asli.
// dry=true hanya menghitung, tanpa mengubah apa pun.
export async function applyImport(projectId: string, jsonText: string, onlyVerified: boolean, dry: boolean): Promise<ImportResult> {
  const empty: ImportResult = { ok: false, docs: 0, photos: 0, skippedUnverified: 0, unmatchedDocs: [], unmatchedPhotos: [] };
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect("/login");
  if (!UUID_RE.test(projectId)) return { ...empty, error: "ID project tidak valid." };
  if (jsonText.length > 2_000_000) return { ...empty, error: "File terlalu besar." };

  let data: Rec;
  try { data = JSON.parse(jsonText); } catch { return { ...empty, error: "File bukan JSON yang valid." }; }
  if (!data || data.format !== "keihai-import") return { ...empty, error: "Ini bukan file hasil Pembaca Dokumen Kei Hai." };

  const [docsQ, photosQ] = await Promise.all([
    supabase.from("project_documents").select("id,file_name").eq("project_id", projectId),
    supabase.from("project_photos").select("id,original_name,category").eq("project_id", projectId),
  ]);
  if (docsQ.error) return { ...empty, error: docsQ.error.message };
  // Sebelum schema-v4 dijalankan, kolom original_name belum ada: foto tidak bisa dicocokkan.
  const photoRows = photosQ.error ? [] : (photosQ.data ?? []);

  const res: ImportResult = { ...empty, ok: true };
  const docTypes = new Set<string>(DOCUMENT_TYPES.map(t => t.value));
  const cats = new Set<string>(PHOTO_CATEGORIES.map(c => c.value));

  for (const d of list(data.documents)) {
    if (onlyVerified && d.verified !== true) { res.skippedUnverified++; continue; }
    const name = key(d.file_name);
    const rows = (docsQ.data ?? []).filter(r => key(r.file_name) === name);
    if (!rows.length) { res.unmatchedDocs.push(str(d.file_name, 80)); continue; }
    const patch: Record<string, string> = {};
    const type = str(d.doc_type, 20);
    if (docTypes.has(type)) patch.doc_type = type;
    const title = str(d.title, 200); if (title) patch.title = title;
    const ref = str(d.reference_no, 120); if (ref) patch.reference_no = ref;
    const notes = [
      str(d.issuer, 120) && `Penerbit: ${str(d.issuer, 120)}`,
      str(d.person_name, 120) && `Pemegang: ${str(d.person_name, 120)}`,
      str(d.issue_date, 10) && `Terbit: ${str(d.issue_date, 10)}`,
      str(d.valid_until, 10) && `Berlaku sampai: ${str(d.valid_until, 10)}`,
      str(d.notes, 300),
    ].filter(Boolean).join(" · ");
    if (notes) patch.notes = notes.slice(0, 600);
    if (!Object.keys(patch).length) continue;
    if (!dry) {
      const { error } = await supabase.from("project_documents").update(patch).in("id", rows.map(r => r.id)).eq("project_id", projectId);
      if (error) return { ...res, ok: false, error: error.message };
    }
    res.docs += rows.length;
  }

  for (const ph of list(data.photos)) {
    if (onlyVerified && ph.verified !== true) { res.skippedUnverified++; continue; }
    const name = key(ph.file_name);
    const rows = photoRows.filter(r => key(r.original_name) === name);
    if (!rows.length) { res.unmatchedPhotos.push(str(ph.file_name, 80)); continue; }
    const base: Record<string, string> = {};
    const t = str(ph.caption_title, 60); if (t) base.caption_title = t;
    const c = str(ph.caption_desc, 200); if (c) base.caption_desc = c;
    const cat = str(ph.category, 20);
    if (!Object.keys(base).length && !cats.has(cat)) continue;
    if (!dry) {
      for (const r of rows) {
        // Kategori hanya diganti kalau masih bawaan "site"; pilihan manual (sebelum/sesudah dll) tidak ditimpa.
        const patch = { ...base, ...(cats.has(cat) && r.category === "site" ? { category: cat } : {}) };
        const { error } = await supabase.from("project_photos").update(patch).eq("id", r.id).eq("project_id", projectId);
        if (error) return { ...res, ok: false, error: error.message };
      }
    }
    res.photos += rows.length;
  }

  if (!dry) {
    revalidatePath(`/projects/${projectId}`);
    revalidatePath(`/projects/${projectId}/documents`);
    revalidatePath(`/projects/${projectId}/photos`);
  }
  return res;
}
