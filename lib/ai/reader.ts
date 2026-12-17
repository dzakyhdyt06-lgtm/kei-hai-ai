// Pembaca dokumen dan foto. Pakai Claude (ANTHROPIC_API_KEY) kalau ada, kalau tidak pakai Gemini.
// Kunci hanya dibaca di server (jangan pakai awalan NEXT_PUBLIC_).
import { geminiConfigured, geminiJson, type GeminiPart, type GeminiResult } from "@/lib/ai/gemini";

export type { GeminiPart as ReaderPart, GeminiResult as ReaderResult };
export const READER_MODEL = process.env.READER_MODEL || "claude-haiku-5-5";

export function readerConfigured(): boolean {
  return Boolean(process.env.ANTHROPIC_API_KEY) || geminiConfigured();
}

type Block =
  | { type: "text"; text: string }
  | { type: "image"; source: { type: "base64"; media_type: string; data: string } }
  | { type: "document"; source: { type: "base64"; media_type: "application/pdf"; data: string } };

function toBlocks(parts: GeminiPart[]): Block[] {
  return parts.map((p): Block => {
    if ("text" in p) return { type: "text", text: p.text };
    const { mime_type, data } = p.inline_data;
    return mime_type === "application/pdf"
      ? { type: "document", source: { type: "base64", media_type: "application/pdf", data } }
      : { type: "image", source: { type: "base64", media_type: mime_type, data } };
  });
}

async function claudeJson(parts: GeminiPart[], apiKey: string): Promise<GeminiResult> {
  try {
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": apiKey, "anthropic-version": "2023-06-01" },
      body: JSON.stringify({
        model: READER_MODEL,
        max_tokens: 2000,
        temperature: 0,
        system: "Balas HANYA dengan JSON valid sesuai format yang diminta, tanpa teks lain dan tanpa pagar kode.",
        messages: [{ role: "user", content: toBlocks(parts) }],
      }),
      signal: AbortSignal.timeout(55_000),
    });
    if (res.status === 429) return { ok: false, reason: "rate", message: "Terlalu banyak permintaan ke Claude. Coba lagi sebentar." };
    if (res.status === 401) return { ok: false, reason: "failed", message: "Kunci Claude ditolak (kode 401). Cek ANTHROPIC_API_KEY." };
    if (res.status === 400 || res.status === 402) {
      const body = await res.text().catch(() => "");
      console.error("[claude] status", res.status, body.slice(0, 300));
      const credit = /credit|balance|billing/i.test(body);
      return { ok: false, reason: "failed", message: credit ? "Saldo API Claude habis. Isi saldo di console.anthropic.com." : `Claude menolak permintaan (kode ${res.status}).` };
    }
    if (!res.ok) { console.error("[claude] status", res.status); return { ok: false, reason: "failed", message: `Server Claude bermasalah (kode ${res.status}).` }; }
    const data = await res.json();
    const text: string = (data?.content ?? []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("");
    if (!text) return { ok: false, reason: "failed", message: "Claude tidak memberi jawaban." };
    const cleaned = text.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
    try { return { ok: true, json: JSON.parse(cleaned) }; }
    catch {
      const m = cleaned.match(/[\[{][\s\S]*[\]}]/);
      if (m) { try { return { ok: true, json: JSON.parse(m[0]) }; } catch { /* jatuh ke bawah */ } }
      return { ok: false, reason: "bad_json", message: "Jawaban Claude tidak terbaca." };
    }
  } catch (e) {
    console.error("[claude] fetch gagal", (e as Error)?.name, (e as Error)?.message);
    return { ok: false, reason: "failed", message: "Koneksi ke Claude gagal atau terlalu lama." };
  }
}

export async function readerJson(parts: GeminiPart[]): Promise<GeminiResult> {
  const key = process.env.ANTHROPIC_API_KEY;
  if (key) return claudeJson(parts, key);
  return geminiJson(parts);
}
