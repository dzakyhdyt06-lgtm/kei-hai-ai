'use server';

import { templateByKey } from "@/lib/checklist-templates";
import { insertTemplateItems } from "@/lib/checklist-apply";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { isProjectStatus } from "@/lib/status";
import { STORAGE_BUCKET } from "@/lib/labels";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function text(formData: FormData, key: string): string | null {
  return String(formData.get(key) || "").trim() || null;
}

function date(formData: FormData, key: string): string | null {
  const value = String(formData.get(key) || "").trim();
  return DATE_RE.test(value) ? value : null;
}

// Field yang sama dipakai saat membuat dan mengedit project.
function readProjectFields(formData: FormData) {
  return {
    project_type_name: String(formData.get("project_type_name") || "").trim().replace(/\s+/g, " ").slice(0, 60),
    name: String(formData.get("name") || "").trim(),
    customer_name: text(formData, "customer_name"),
    site_name: text(formData, "site_name"),
    site_address: text(formData, "site_address"),
    purchase_order_no: text(formData, "purchase_order_no"),
    quotation_no: text(formData, "quotation_no"),
    description: text(formData, "description"),
    start_date: date(formData, "start_date"),
    target_end_date: date(formData, "target_end_date"),
  };
}

function validateFields(fields: ReturnType<typeof readProjectFields>): string | null {
  if (!fields.name || !fields.project_type_name) return "Nama project dan jenis laporan wajib diisi.";
  if (fields.start_date && fields.target_end_date && fields.target_end_date < fields.start_date) {
    return "Target selesai tidak boleh lebih awal dari tanggal mulai.";
  }
  return null;
}


type Supabase = Awaited<ReturnType<typeof createClient>>;

// Jenis project diketik bebas. Pakai jenis yang sudah ada bila namanya sama (tanpa beda huruf besar/kecil),
// kalau belum ada, buat jenis baru.
async function resolveProjectType(supabase: Supabase, name: string): Promise<{ id?: string; error?: string }> {
  const pattern = name.replace(/[\\%_]/g, (c) => "\\" + c);
  const { data: found } = await supabase.from("project_types").select("id").ilike("name", pattern).limit(1).maybeSingle();
  if (found) return { id: found.id };
  const slug = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "").slice(0, 40) || "jenis";
  const code = `${slug}_${Math.random().toString(36).slice(2, 6)}`;
  const { data, error } = await supabase.from("project_types").insert({ code, name }).select("id").single();
  if (error) return { error: error.message };
  return { id: data.id };
}

function toRow(fields: ReturnType<typeof readProjectFields>, typeId: string) {
  const { project_type_name: _ignored, ...rest } = fields;
  void _ignored;
  return { ...rest, project_type_id: typeId };
}

export async function createProject(formData: FormData) {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect("/login");
  const fields = readProjectFields(formData);
  const tpl = templateByKey(String(formData.get("report_template") || ""));
  if (!fields.project_type_name && tpl) fields.project_type_name = tpl.name; // jenis project mengikuti jenis laporan
  const invalid = validateFields(fields);
  if (invalid) redirect("/projects/new?error=" + encodeURIComponent(invalid));
  const type = await resolveProjectType(supabase, fields.project_type_name);
  if (!type.id) redirect("/projects/new?error=" + encodeURIComponent(type.error ?? "Gagal menyimpan jenis project."));
  const { data, error } = await supabase
    .from("projects")
    .insert({ ...toRow(fields, type.id), owner_id: user.id, status: "draft" })
    .select("id")
    .single();
  if (error) redirect("/projects/new?error=" + encodeURIComponent(error.message));
  // Jenis laporan dipilih di awal: daftar dokumennya langsung disiapkan. Gagal di sini tidak membatalkan project.
  if (tpl) { try { await insertTemplateItems(supabase, user.id, data.id as string, tpl); } catch { /* bisa dipilih lagi dari tab Dokumen */ } }
  revalidatePath("/dashboard");
  revalidatePath("/projects");
  redirect(`/projects/${data.id}`);
}

export async function updateProject(formData: FormData) {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect("/login");
  const id = String(formData.get("project_id") || "");
  if (!UUID_RE.test(id)) redirect("/projects");
  const editUrl = `/projects/${id}/edit`;
  const fields = readProjectFields(formData);
  const invalid = validateFields(fields);
  if (invalid) redirect(`${editUrl}?error=${encodeURIComponent(invalid)}`);
  const actual_end_date = date(formData, "actual_end_date");
  const type = await resolveProjectType(supabase, fields.project_type_name);
  if (!type.id) redirect(`${editUrl}?error=${encodeURIComponent(type.error ?? "Gagal menyimpan jenis project.")}`);
  // RLS memastikan hanya pemilik yang bisa mengubah; updated_at diisi trigger database.
  const { data, error } = await supabase
    .from("projects")
    .update({ ...toRow(fields, type.id), actual_end_date })
    .eq("id", id)
    .select("id");
  if (error) redirect(`${editUrl}?error=${encodeURIComponent(error.message)}`);
  if (!data?.length) redirect(`${editUrl}?error=${encodeURIComponent("Project tidak ditemukan atau Anda tidak punya akses.")}`);
  revalidatePath(`/projects/${id}`);
  revalidatePath("/projects");
  revalidatePath("/dashboard");
  redirect(`/projects/${id}?saved=1`);
}

export async function updateProjectStatus(formData: FormData) {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect("/login");
  const id = String(formData.get("project_id") || "");
  const status = String(formData.get("status") || "");
  if (!UUID_RE.test(id)) throw new Error("ID project tidak valid");
  if (!isProjectStatus(status)) throw new Error("Status tidak valid");
  // updated_at diperbarui otomatis oleh trigger di database (lihat supabase/schema-v1.sql).
  const { error } = await supabase.from("projects").update({ status }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath(`/projects/${id}`);
  revalidatePath("/projects");
  revalidatePath("/dashboard");
}

// Hapus project beserta semua foto, dokumen, dan laporannya (cascade di database).
// File di Storage dihapus dulu supaya tidak tertinggal.
export async function deleteProject(formData: FormData) {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect("/login");
  const id = String(formData.get("project_id") || "");
  if (!UUID_RE.test(id)) throw new Error("ID project tidak valid");

  const [photos, docs] = await Promise.all([
    supabase.from("project_photos").select("storage_path").eq("project_id", id),
    supabase.from("project_documents").select("storage_path").eq("project_id", id),
  ]);
  const paths = [...(photos.data ?? []), ...(docs.data ?? [])]
    .map(r => r.storage_path as string | null)
    .filter((p): p is string => !!p);
  for (let i = 0; i < paths.length; i += 100) {
    await supabase.storage.from(STORAGE_BUCKET).remove(paths.slice(i, i + 100));
  }

  const { data, error } = await supabase.from("projects").delete().eq("id", id).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("Project tidak ditemukan atau Anda tidak punya akses.");
  revalidatePath("/projects");
  revalidatePath("/dashboard");
  redirect("/projects");
}
