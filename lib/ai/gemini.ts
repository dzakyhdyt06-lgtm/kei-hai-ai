// Pembacaan dokumen dan foto lewat Gemini API (jatah gratis ada, tapi terbatas).
// Kunci rahasia hanya dibaca di server: GEMINI_API_KEY (jangan diberi awalan NEXT_PUBLIC_).
export const GEMINI_MODEL = process.env.GEMINI_MODEL || "gemini-flash-latest";

export function geminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY);
}

export type GeminiPart = { text: string } | { inline_data: { mime_type: string; data: string } };
export type GeminiResult = { ok: true; json: unknown } | { ok: false; reason: "no_key" | "rate" | "failed" | "bad_json"; message: string };

const MODELS = Array.from(new Set([GEMINI_MODEL, "gemini-2.5-flash", "gemini-2.5-flash-lite"]));
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function geminiJson(parts: GeminiPart[]): Promise<GeminiResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) return { ok: false, reason: "no_key", message: "Kunci Gemini belum dipasang di server." };
  const deadline = Date.now() + 52_000;
  let last: GeminiResult = { ok: false, reason: "failed", message: "Gemini tidak bisa dihubungi." };
  for (const model of MODELS) {
    // Server sibuk (5xx): coba ulang sebentar. Model tidak ada (404) atau jatah habis (429): pindah ke model cadangan.
    for (let attempt = 0; attempt < 3; attempt++) {
      const left = deadline - Date.now();
      if (left < 4000) return last;
      let status = 0;
      try {
        const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "x-goog-api-key": key },
          body: JSON.stringify({ contents: [{ role: "user", parts }], generationConfig: { responseMimeType: "application/json", temperature: 0 } }),
          signal: AbortSignal.timeout(Math.min(25_000, left)),
        });
        status = res.status;
        if (res.ok) {
          const data = await res.json();
          const text: string | undefined = data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("");
          if (!text) { last = { ok: false, reason: "failed", message: "Gemini tidak memberi jawaban." }; break; }
          try { return { ok: true, json: JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, "")) }; }
          catch { return { ok: false, reason: "bad_json", message: "Jawaban Gemini tidak terbaca." }; }
        }
      } catch (e) {
        const err = e as { name?: string; message?: string; cause?: { code?: string } };
        console.error("[gemini] fetch gagal", model, attempt, err?.name, err?.message, err?.cause?.code);
        last = { ok: false, reason: "failed", message: `Koneksi ke Gemini gagal atau terlalu lama (${err?.name ?? "error"}${err?.cause?.code ? " " + err.cause.code : ""}).` };
        continue;
      }
      console.error("[gemini] status", model, attempt, status);
      if (status === 429) { last = { ok: false, reason: "rate", message: "Jatah gratis Gemini sedang habis atau terlalu cepat. Coba lagi sebentar." }; break; }
      if (status >= 500) { last = { ok: false, reason: "failed", message: `Server Gemini sedang penuh (kode ${status}). Coba lagi nanti.` }; await sleep(1500 * (attempt + 1)); continue; }
      last = { ok: false, reason: "failed", message: `Gemini menolak permintaan (kode ${status}).` };
      break;
    }
  }
  return last;
}
