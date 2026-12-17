import type { SupabaseClient } from "@supabase/supabase-js";
import type { ReportTemplate } from "@/lib/checklist-templates";

// Menambahkan item template ke project. Item yang sudah ada tidak disentuh. Melempar error kalau gagal menyimpan.
export async function insertTemplateItems(supabase: SupabaseClient, userId: string, projectId: string, tpl: ReportTemplate) {
  const { data: existing } = await supabase.from("project_checklist_items").select("item_key,sort_order").eq("project_id", projectId);
  const have = new Set((existing ?? []).map(r => r.item_key as string));
  const start = Math.max(0, ...(existing ?? []).map(r => (r.sort_order as number) ?? 0)) + 1;
  const rows = tpl.items.filter(i => !have.has(i.key)).map((i, n) => ({
    project_id: projectId, owner_id: userId, item_key: i.key, label: i.label, hint: i.hint ?? null,
    doc_type: i.docType, required: i.required, sort_order: start + n,
  }));
  if (rows.length) {
    const { error } = await supabase.from("project_checklist_items").insert(rows);
    if (error) throw new Error(error.message);
  }
  await supabase.from("projects").update({ report_template: tpl.key }).eq("id", projectId);
}
