import type { SupabaseClient } from "@supabase/supabase-js";
import { matchDocuments, type MatchDoc, type MatchItem } from "@/lib/ai/services/checklistMatchService";

// Menghubungkan dokumen yang belum terhubung ke item daftar. Tidak pernah mengubah dokumen yang sudah dihubungkan manual.
// Mengembalikan jumlah dokumen yang berhasil dicocokkan. Gagal diam-diam (0) kalau daftar belum ada.
export async function runChecklistMatch(supabase: SupabaseClient, projectId: string, onlyDocIds?: string[]): Promise<number> {
  const { data: itemRows, error } = await supabase.from("project_checklist_items").select("id,item_key,label,hint,doc_type,status").eq("project_id", projectId);
  if (error || !itemRows?.length) return 0;
  const items = itemRows.filter(r => r.status !== "na");
  if (!items.length) return 0;
  let q = supabase.from("project_documents").select("id,title,doc_type,reference_no,file_name,notes").eq("project_id", projectId).is("checklist_item_id", null);
  if (onlyDocIds?.length) q = q.in("id", onlyDocIds);
  const { data: docRows } = await q.limit(40);
  if (!docRows?.length) return 0;
  const { matches } = await matchDocuments(
    items.map(r => ({ key: r.item_key, label: r.label, hint: r.hint, doc_type: r.doc_type }) as MatchItem),
    docRows as MatchDoc[],
  );
  const idByKey = new Map(items.map(r => [r.item_key as string, r.id as string]));
  let n = 0;
  for (const [docId, key] of matches) {
    const itemId = idByKey.get(key);
    if (!itemId) continue;
    const { error: e } = await supabase.from("project_documents").update({ checklist_item_id: itemId }).eq("id", docId).eq("project_id", projectId).is("checklist_item_id", null);
    if (!e) n++;
  }
  return n;
}
