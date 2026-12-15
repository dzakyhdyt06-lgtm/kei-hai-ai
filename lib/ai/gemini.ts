// Pembacaan dokumen dan foto lewat Gemini API (jatah gratis ada, tapi terbatas).
// Kunci rahasia hanya dibaca di server: GEMINI_API_KEY (jangan diberi awalan NEXT_PUBLIC_).
export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";

export function geminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

export type GeminiPart = { text: string } | { inline_data: { mime_type: string; data: string } };
export type GeminiResult = { ok: true; json: unknown } | { ok: false; reason: "no_key" | "rate" | "failed" | "bad_json"; message: string };

export async function geminiJson(parts: GeminiPart[]): Promise<GeminiResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { ok: false, reason: "no_key", message: "Kunci Gemini belum dipasang di server." };
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json", temperature: 0 } }),
      signal: AbortSignal.timeout(50_000),
    });
    if (res.status === 429) return { ok: false, reason: "rate", message: "Jatah gratis Gemini sedang habis atau terlalu cepat. Coba lagi sebentar." };
    if (!res.ok) return { ok: false, reason: "failed", message: `Gemini menolak permintaan (kode ${res.status}).` };
    const data = await res.json();
    const text: string | undefined = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("");
    if (!text) return { ok: false, reason: "failed", message: "Gemini tidak memberi jawaban." };
    try { return { ok: true, json: JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")) }; }
    catch { return { ok: false, reason: "bad_json", message: "Jawaban Gemini tidak terbaca." }; }
  } catch {
    return { ok: false, reason: "failed", message: "Koneksi ke Gemini gagal atau terlalu lama." };
  }
}
