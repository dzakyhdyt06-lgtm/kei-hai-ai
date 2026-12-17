// Satu-satunya pintu ke Claude API. Semua panggilan AI lewat server dan lewat file ini.
// Kunci rahasia hanya dibaca di server (ANTHROPIC_API_KEY, jangan pakai awalan NEXT_PUBLIC_).
import Anthropic from "@anthropic-ai/sdk";

export const DEFAULT_MODEL = "claude-sonnet-5-5"; // analisis utama dan penulisan laporan
export const DEFAULT_FAST_MODEL = "claude-haiku-5-5"; // tugas sederhana dan hemat (caption foto)

export const claudeModel = () => process.env.CLAUDE_MODEL || process.env.ANTHROPIC_MODEL || DEFAULT_MODEL;
export const claudeFastModel = () => process.env.CLAUDE_FAST_MODEL || DEFAULT_FAST_MODEL;
export const claudeConfigured = () => Boolean(process.env.ANTHROPIC_API_KEY);

export type AiFailReason = "no_key" | "rate" | "auth" | "credit" | "size" | "busy" | "network" | "failed" | "bad_json";
export class AiError extends Error {
  constructor(public reason: AiFailReason, message: string, public status?: number, public retryable = false) { super(message); }
}

export type Usage = { input: number; output: number; model: string };

function client(timeoutMs: number) {
  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new AiError("no_key", "Kunci Claude belum dipasang di server (ANTHROPIC_API_KEY).");
  // Percobaan ulang diatur di bawah (hanya untuk error sementara), jadi SDK tidak mengulang sendiri.
  return new Anthropic({ apiKey, maxRetries: 0, timeout: timeoutMs });
}

// Ubah error SDK menjadi pesan jelas untuk pengguna dan tandai apakah layak dicoba ulang.
export function toAiError(e: unknown): AiError {
  if (e instanceof AiError) return e;
  if (e instanceof Anthropic.APIConnectionTimeoutError) return new AiError("network", "Claude terlalu lama menjawab. Coba lagi.", undefined, true);
  if (e instanceof Anthropic.APIConnectionError) return new AiError("network", "Koneksi ke Claude gagal. Cek internet server lalu coba lagi.", undefined, true);
  if (e instanceof Anthropic.APIError) {
    const s = e.status ?? 0;
    const msg = String(e.message ?? "");
    if (s === 400 && /credit|balance|billing/i.test(msg)) return new AiError("credit", "Saldo API Claude habis. Isi saldo di console.anthropic.com (Billing).", s);
    if (s === 400) return new AiError("failed", "Claude menolak isi permintaan (400). File mungkin rusak, terkunci password, atau terlalu banyak halaman.", s);
    if (s === 401) return new AiError("auth", "Kunci Claude ditolak (401). Cek ANTHROPIC_API_KEY di Vercel.", s);
    if (s === 403) return new AiError("auth", "Kunci Claude tidak punya izin (403). Cek akun dan akses model di console.anthropic.com.", s);
    if (s === 404) return new AiError("failed", "Model Claude tidak ditemukan (404). Cek isi CLAUDE_MODEL / CLAUDE_FAST_MODEL.", s);
    if (s === 413) return new AiError("size", "File terlalu besar untuk Claude (413). Kecilkan ukuran atau kurangi jumlah file.", s);
    if (s === 429) return new AiError("rate", "Terlalu banyak permintaan ke Claude (429). Coba lagi sebentar.", s, true);
    if (s === 529) return new AiError("busy", "Server Claude sedang penuh (529). Coba lagi sebentar.", s, true);
    if (s >= 500) return new AiError("busy", `Server Claude bermasalah (${s}). Coba lagi sebentar.`, s, true);
    return new AiError("failed", `Claude menolak permintaan (kode ${s}).`, s);
  }
  return new AiError("failed", e instanceof Error ? e.message : "Kesalahan tidak diketahui.");
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// Coba ulang hanya untuk error sementara (429, 5xx, 529, jaringan), maksimal `attempts` kali. Error permanen langsung dilempar.
async function withRetry<T>(fn: () => Promise<T>, attempts: number): Promise<T> {
  let last: AiError | undefined;
  for (let i = 0; i < attempts; i++) {
    try { return await fn(); }
    catch (e) {
      last = toAiError(e);
      console.error("[claude]", last.reason, last.status ?? "", `percobaan ${i + 1}/${attempts}`);
      if (!last.retryable || i === attempts - 1) throw last;
      await sleep(1200 * (i + 1) ** 2);
    }
  }
  throw last ?? new AiError("failed", "Gagal menghubungi Claude.");
}

export type CreateParams = Omit<Anthropic.MessageCreateParamsNonStreaming, "model"> & { model?: string };

// Panggilan Messages API dengan retry dan pencatatan token.
export async function claudeMessage(params: CreateParams, opts: { timeoutMs?: number; attempts?: number } = {}) {
  const model = params.model ?? claudeModel();
  const message = await withRetry(() => client(opts.timeoutMs ?? 55_000).messages.create({ ...params, model }), opts.attempts ?? 3);
  const usage: Usage = { input: message.usage.input_tokens, output: message.usage.output_tokens, model };
  console.info("[claude] token", model, usage.input, "masuk", usage.output, "keluar");
  return { message, usage };
}

export type ReaderPart =
  | { text: string }
  | { image: { mime: string; data: string } }
  | { pdf: { data: string } };

function toBlocks(parts: ReaderPart[]): Anthropic.ContentBlockParam[] {
  return parts.map((p): Anthropic.ContentBlockParam => {
    if ("text" in p) return { type: "text", text: p.text };
    if ("pdf" in p) return { type: "document", source: { type: "base64", media_type: "application/pdf", data: p.pdf.data } };
    return { type: "image", source: { type: "base64", media_type: p.image.mime as "image/jpeg" | "image/png" | "image/webp" | "image/gif", data: p.image.data } };
  });
}

// Minta Claude menjawab JSON saja untuk dokumen atau foto yang dikirim.
export async function claudeJson(parts: ReaderPart[], opts: { model?: string; maxTokens: number }): Promise<{ json: unknown; usage: Usage }> {
  const { message, usage } = await claudeMessage({
    model: opts.model,
    max_tokens: opts.maxTokens,
    system: "Balas HANYA dengan JSON valid sesuai format yang diminta, tanpa teks lain dan tanpa pagar kode.",
    messages: [{ role: "user", content: toBlocks(parts) }],
  });
  if (message.stop_reason === "max_tokens") throw new AiError("failed", "Jawaban Claude terpotong. Coba lagi.");
  const text = message.content.filter((b): b is Anthropic.TextBlock => b.type === "text").map(b => b.text).join("");
  if (!text) throw new AiError("failed", "Claude tidak memberi jawaban.");
  const cleaned = text.replace(/^```(?:json)?\s*|\s*```$/g, "").trim();
  try { return { json: JSON.parse(cleaned), usage }; }
  catch {
    const m = cleaned.match(/[\[{][\s\S]*[\]}]/);
    if (m) { try { return { json: JSON.parse(m[0]), usage }; } catch { /* jatuh ke bawah */ } }
    throw new AiError("bad_json", "Jawaban Claude tidak terbaca.");
  }
}
