'use server';

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { DOCUMENT_TYPES, PHOTO_CATEGORIES, STORAGE_BUCKET, UUID_RE } from "@/lib/labels";

async function authed() {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect("/login");
  return supabase;
}

function ids(formData: FormData, key: string) {
  const projectId = String(formData.get("project_id") || "");
  const id = String(formData.get(key) || "");
  if (!UUID_RE.test(projectId) || !UUID_RE.test(id)) throw new Error("ID tidak valid");
  return { projectId, id };
}

const clean = (v: FormDataEntryValue | null, max = 300) => String(v ?? "").trim().slice(0, max) || null;

// ---------- Foto ----------
export async function updatePhoto(formData: FormData) {
  const supabase = await authed();
  const { projectId, id } = ids(formData, "photo_id");
  const category = String(formData.get("category") || "");
  if (!PHOTO_CATEGORIES.some(c => c.value === category)) throw new Error("Kategori tidak valid");
  const { error } = await supabase.from("project_photos").update({
    category,
    caption_title: clean(formData.get("caption_title"), 60),
    caption_desc: clean(formData.get("caption_desc"), 200),
    include_in_report: formData.get("include_in_report") === "on",
  }).eq("id", id).eq("project_id", projectId);
  if (error) throw new Error(error.message);
  revalidatePath(`/projects/${projectId}/photos`);
}

export async function deletePhoto(formData: FormData) {
  const supabase = await authed();
  const { projectId, id } = ids(formData, "photo_id");
  const { data } = await supabase.from("project_photos").select("storage_path").eq("id", id).maybeSingle();
  if (data?.storage_path) await supabase.storage.from(STORAGE_BUCKET).remove([data.storage_path]);
  const { error } = await supabase.from("project_photos").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/projects/${projectId}/photos`);
  revalidatePath(`/projects/${projectId}`);
}

// ---------- Dokumen ----------
export async function updateDocument(formData: FormData) {
  const supabase = await authed();
  const { projectId, id } = ids(formData, "document_id");
  const docType = String(formData.get("doc_type") || "");
  if (!DOCUMENT_TYPES.some(d => d.value === docType)) throw new Error("Jenis dokumen tidak valid");
  const title = clean(formData.get("title"), 160);
  if (!title) throw new Error("Judul dokumen wajib diisi");
  const { error } = await supabase.from("project_documents").update({
    doc_type: docType,
    title,
    reference_no: clean(formData.get("reference_no"), 120),
    notes: clean(formData.get("notes"), 500),
    checklist_item_id: UUID_RE.test(String(formData.get("checklist_item_id") || "")) ? String(formData.get("checklist_item_id")) : null,
  }).eq("id", id).eq("project_id", projectId);
  if (error) throw new Error(error.message);
  revalidatePath(`/projects/${projectId}/documents`);
}

export async function deleteDocument(formData: FormData) {
  const supabase = await authed();
  const { projectId, id } = ids(formData, "document_id");
  const { data } = await supabase.from("project_documents").select("storage_path").eq("id", id).maybeSingle();
  if (data?.storage_path) await supabase.storage.from(STORAGE_BUCKET).remove([data.storage_path]);
  const { error } = await supabase.from("project_documents").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/projects/${projectId}/documents`);
  revalidatePath(`/projects/${projectId}`);
}

// Mengubah kategori foto saja (caption dan pengaturan lain tidak disentuh).
export async function setPhotoCategory(formData: FormData) {
  const supabase = await authed();
  const { projectId, id } = ids(formData, "photo_id");
  const category = String(formData.get("category") || "");
  if (!PHOTO_CATEGORIES.some(c => c.value === category)) throw new Error("Kategori tidak valid");
  const { error } = await supabase.from("project_photos").update({ category }).eq("id", id).eq("project_id", projectId);
  if (error) throw new Error(error.message);
  revalidatePath(`/projects/${projectId}/photos`);
}
