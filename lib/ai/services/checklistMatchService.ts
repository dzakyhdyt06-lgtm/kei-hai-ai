// Mencocokkan dokumen yang sudah diunggah ke item daftar dokumen jenis laporan.
// Hanya memakai data teks (judul, jenis, nomor, catatan, nama file), jadi murah dan cepat (Haiku).
import { claudeFastModel, claudeJson, type Usage } from "@/lib/ai/claudeClient";

export type MatchItem = { key: string; label: string; hint: string | null; doc_type: string };
export type MatchDoc = { id: string; title: string; doc_type: string; reference_no: string | null; file_name: string; notes: string | null };

const PROMPT = (items: MatchItem[], docs: MatchDoc[]) => `You match uploaded project documents to a required-document checklist for a fabrication company report. Use ONLY the information given below.

CHECKLIST ITEMS (key | label | hint | doc_type):
${items.map(i => `${i.key} | ${i.label} | ${i.hint ?? "-"} | ${i.doc_type}`).join("\n")}

UPLOADED DOCUMENTS (id | title | type | reference no | file name | notes):
${docs.map(d => `${d.id} | ${d.title} | ${d.doc_type} | ${d.reference_no ?? "-"} | ${d.file_name} | ${(d.notes ?? "-").slice(0, 200)}`).join("\n")}

Reply with ONLY a JSON array, one object per document: [{"id": string, "item_key": string|null}]
Rules:
- item_key must be one of the keys above, and only when the document clearly is (or belongs to) that checklist item. Several documents may belong to the same item.
- If it is unclear, or no item fits, use null. Never guess.`;

export async function matchDocuments(items: MatchItem[], docs: MatchDoc[]): Promise<{ matches: Map<string, string>; usage: Usage }> {
  const { json, usage } = await claudeJson([{ text: PROMPT(items, docs) }], { model: claudeFastModel(), maxTokens: 800 + docs.length * 40 });
  const keys = new Set(items.map(i => i.key));
  const ids = new Set(docs.map(d => d.id));
  const matches = new Map<string, string>();
  if (Array.isArray(json)) for (const r of json as Record<string, unknown>[]) {
    if (r && typeof r.id === "string" && typeof r.item_key === "string" && ids.has(r.id) && keys.has(r.item_key)) matches.set(r.id, r.item_key);
  }
  return { matches, usage };
}
