'use server';

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { UUID_RE } from "@/lib/labels";
import { templateByKey } from "@/lib/checklist-templates";
import { runChecklistMatch } from "@/lib/checklist-match";

async function authed() {
  const supabase = await createClient();
  const user = await getAuthUser(supabase);
  if (!user) redirect("/login");
  return { supabase, user };
}

function pid(formData: FormData) {
  const projectId = String(formData.get("project_id") || "");
  if (!UUID_RE.test(projectId)) throw new Error("ID tidak valid");
  return projectId;
}

function iid(formData: FormData) {
  const id = String(formData.get("item_id") || "");
  if (!UUID_RE.test(id)) throw new Error("ID tidak valid");
  return id;
}

const done = (projectId: string) => revalidatePath(`/projects/${projectId}/documents`);

// Menambahkan item template ke project. Item yang sudah ada dan dokumen yang sudah diunggah tidak disentuh.
export async function applyTemplate(formData: FormData) {
  const { supabase, user } = await authed();
  const projectId = pid(formData);
  const tpl = templateByKey(String(formData.get("template") || ""));
  if (!tpl) throw new Error("Jenis laporan tidak dikenal");
  const { data: project } = await supabase.from("projects").select("id").eq("id", projectId).maybeSingle();
  if (!project) throw new Error("Project tidak ditemukan");
  const { data: existing } = await supabase.from("project_checklist_items").select("item_key,sort_order").eq("project_id", projectId);
  const have = new Set((existing ?? []).map(r => r.item_key as string));
  const start = Math.max(0, ...(existing ?? []).map(r => (r.sort_order as number) ?? 0)) + 1;
  const rows = tpl.items.filter(i => !have.has(i.key)).map((i, n) => ({
    project_id: projectId, owner_id: user.id, item_key: i.key, label: i.label, hint: i.hint ?? null,
    doc_type: i.docType, required: i.required, sort_order: start + n,
  }));
  if (rows.length) {
    const { error } = await supabase.from("project_checklist_items").insert(rows);
    if (error) throw new Error(error.message);
  }
  await supabase.from("projects").update({ report_template: tpl.key }).eq("id", projectId);
  // Dokumen yang sudah diunggah sebelum template dipilih ikut dicocokkan (gagal diam-diam).
  try { await runChecklistMatch(supabase, projectId); } catch { /* bisa dicocokkan ulang dari tombol */ }
  done(projectId);
}

export async function toggleNotApplicable(formData: FormData) {
  const { supabase } = await authed();
  const projectId = pid(formData), id = iid(formData);
  const { data } = await supabase.from("project_checklist_items").select("status").eq("id", id).eq("project_id", projectId).maybeSingle();
  if (!data) return;
  const { error } = await supabase.from("project_checklist_items").update({ status: data.status === "na" ? "pending" : "na" }).eq("id", id).eq("project_id", projectId);
  if (error) throw new Error(error.message);
  done(projectId);
}

export async function addChecklistItem(formData: FormData) {
  const { supabase, user } = await authed();
  const projectId = pid(formData);
  const label = String(formData.get("label") || "").trim().slice(0, 120);
  if (!label) return;
  const { data: last } = await supabase.from("project_checklist_items").select("sort_order").eq("project_id", projectId).order("sort_order", { ascending: false }).limit(1);
  const { error } = await supabase.from("project_checklist_items").insert({
    project_id: projectId, owner_id: user.id, item_key: `custom-${crypto.randomUUID().slice(0, 8)}`, label,
    doc_type: "other", required: formData.get("required") === "on", custom: true, sort_order: ((last?.[0]?.sort_order as number) ?? 0) + 1,
  });
  if (error) throw new Error(error.message);
  done(projectId);
}

// Menghapus item dari daftar. Dokumen yang sudah diunggah tetap ada di daftar dokumen.
export async function removeChecklistItem(formData: FormData) {
  const { supabase } = await authed();
  const projectId = pid(formData), id = iid(formData);
  const { error } = await supabase.from("project_checklist_items").delete().eq("id", id).eq("project_id", projectId);
  if (error) throw new Error(error.message);
  done(projectId);
}

// Mencocokkan ulang semua dokumen yang belum terhubung ke item daftar (memakai AI hemat).
export async function matchChecklist(formData: FormData) {
  const { supabase } = await authed();
  const projectId = pid(formData);
  try { await runChecklistMatch(supabase, projectId); } catch { /* tampilkan halaman apa adanya */ }
  done(projectId);
}
