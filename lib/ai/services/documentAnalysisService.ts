// Membaca satu dokumen (PDF atau gambar scan): mill sheet, sertifikat, laporan inspeksi, PO, dll.
import { claudeFastModel, claudeJson, type ReaderPart, type Usage } from "@/lib/ai/claudeClient";

export const DOC_PROMPT = (name: string) => `You are reading ONE document file for the project records of a fabrication company (PT. Kei Hai Liffoku Engineering, Indonesia). File name: ${name}. The document is attached (for Word and Excel files its extracted text follows).

Reply with ONLY one JSON object: {"doc_type": one of po|quotation|drawing|mtc|personnel|kemnaker|inspection|calculation|calibration|other, "title": string, "reference_no": string|null, "issuer": string|null, "issue_date": "YYYY-MM-DD"|null, "valid_until": "YYYY-MM-DD"|null, "person_name": string|null, "confidence": "high"|"medium"|"low", "notes": string|null}

Document types: po = customer purchase order; quotation = supplier quotation; drawing = technical drawing; mtc = material or mill test certificate; personnel = welder, operator, scaffolder or other K3 personnel certificate or licence; kemnaker = Kemnaker certificate for the equipment or tank itself; inspection = inspection, NDT, hydrotest or periodic inspection report; calculation = engineering calculation; calibration = instrument calibration certificate; other = anything else (for example JSEA, permits, maintenance reports).
Rules:
- Every value must come from what is printed in the file. Copy numbers, names and dates character by character. If a value is not clearly legible or not present, use null. Never guess, complete or normalise a number.
- reference_no is the document's own main number (PO no., quotation no., drawing no., certificate no., licence no.). If the file holds several documents, use the first and say so in notes.
- Dates only if printed, converted to YYYY-MM-DD. valid_until only if a validity or expiry date is printed.
- title is the document's own title in its original language, at most 80 characters.
- notes: at most 140 characters, in Indonesian, about anything the reader should double-check (for example a scanned page that is hard to read). Otherwise null.`;

// Analisis dokumen memakai model hemat (Haiku). Hasilnya selalu dicek pengguna terhadap dokumen asli.
export async function analyzeDocument(fileName: string, file: ReaderPart): Promise<{ data: Record<string, unknown>; usage: Usage }> {
  const { json, usage } = await claudeJson([{ text: DOC_PROMPT(fileName) }, file], { model: claudeFastModel(), maxTokens: 1200 });
  if (!json || typeof json !== "object" || Array.isArray(json)) throw new Error("Jawaban AI tidak terbaca.");
  return { data: json as Record<string, unknown>, usage };
}
