// Analisis foto pekerjaan (apa yang terlihat) dan pembuatan judul serta caption foto.
import { claudeFastModel, claudeJson, type ReaderPart, type Usage } from "@/lib/ai/claudeClient";

export const PHOTO_PROMPT = (n: number) => `You are captioning ${n} construction and fabrication project photo(s) for a completion report of PT. Kei Hai Liffoku Engineering. The attached images are in order 1 to ${n}.

Reply with ONLY a JSON array with one object per photo: [{"n": 1, "caption_title": string, "caption_desc": string, "category": "site"|"workshop"|"before"|"after"|"tools"|"other"}]
Rules:
- caption_title: 1 to 4 words, Title Case, English, naming the process or subject (for example "Seam Welding").
- caption_desc: one English sentence of at most 20 words describing only what is visibly shown. Do not claim anyone is certified, and do not guess a date, place, size or material that is not legible.
- category: site = work or installation at the customer site; workshop = fabrication inside a workshop; before = condition before the work starts; after = finished result; tools = tools, machines or measuring instruments; other = unclear or unrelated. Choose "other" when unsure.
- Describe only what is visible. If something cannot be seen clearly, leave it out.`;

export type Caption = { n: number; caption_title: unknown; caption_desc: unknown; category?: unknown };

// Caption memakai model hemat (Haiku): tugasnya sederhana dan jumlah fotonya banyak.
export async function generateCaptions(images: ReaderPart[]): Promise<{ items: Caption[]; usage: Usage }> {
  const { json, usage } = await claudeJson([{ text: PHOTO_PROMPT(images.length) }, ...images], { model: claudeFastModel(), maxTokens: 1500 });
  if (!Array.isArray(json)) throw new Error("Jawaban AI tidak terbaca.");
  return { items: json as Caption[], usage };
}
