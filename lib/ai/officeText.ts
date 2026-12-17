// Mengambil teks dari DOCX dan XLSX di server (tanpa pustaka tambahan) supaya bisa dibaca AI.
import { unzipSync, strFromU8 } from "fflate";

export const OFFICE_EXT = /\.(docx|xlsx)$/i;
const MAX_CHARS = 40_000;

const unesc = (s: string) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&amp;/g, "&");
const text = (xml: string) => unesc(xml.replace(/<[^>]+>/g, ""));

function docxText(files: Record<string, Uint8Array>): string {
  const f = files["word/document.xml"];
  if (!f) return "";
  const xml = strFromU8(f).replace(/<w:tab\/>/g, "\t").replace(/<w:br\/>/g, "\n").replace(/<\/w:p>/g, "\n").replace(/<\/w:tc>/g, "\t");
  return unesc(xml.replace(/<[^>]+>/g, "")).replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

function colIndex(ref: string): number {
  const m = /^([A-Z]+)/.exec(ref); let n = 0;
  for (const ch of m?.[1] ?? "A") n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

function xlsxText(files: Record<string, Uint8Array>): string {
  const shared: string[] = [];
  if (files["xl/sharedStrings.xml"]) {
    for (const si of strFromU8(files["xl/sharedStrings.xml"]).match(/<si>[\s\S]*?<\/si>/g) ?? []) shared.push(text((si.match(/<t[^>]*>[\s\S]*?<\/t>/g) ?? []).join("")));
  }
  const names: string[] = [];
  if (files["xl/workbook.xml"]) for (const m of strFromU8(files["xl/workbook.xml"]).matchAll(/<sheet [^>]*name="([^"]*)"/g)) names.push(unesc(m[1]));
  const sheets = Object.keys(files).filter(k => /^xl\/worksheets\/sheet\d+\.xml$/.test(k)).sort((a, b) => parseInt(a.replace(/\D+/g, "")) - parseInt(b.replace(/\D+/g, "")));
  const out: string[] = [];
  sheets.forEach((k, i) => {
    out.push(`## Sheet: ${names[i] ?? i + 1}`);
    for (const row of strFromU8(files[k]).match(/<row[\s\S]*?<\/row>/g) ?? []) {
      const cells: string[] = [];
      for (const c of row.matchAll(/<c ([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const attrs = c[1], body = c[2] ?? "";
        const ref = /r="([A-Z]+\d+)"/.exec(attrs)?.[1] ?? "A1";
        const t = /t="(\w+)"/.exec(attrs)?.[1];
        const v = /<v>([\s\S]*?)<\/v>/.exec(body)?.[1];
        const val = t === "s" ? shared[Number(v)] ?? "" : t === "inlineStr" ? text(body) : v != null ? unesc(v) : "";
        if (val !== "") cells[colIndex(ref)] = val;
      }
      if (cells.some(Boolean)) out.push(Array.from(cells, x => x ?? "").join("\t"));
    }
  });
  return out.join("\n");
}

// Mengembalikan teks dokumen, atau null kalau file tidak bisa dibaca (rusak atau diberi password).
export function officeToText(buf: Uint8Array, fileName: string): string | null {
  try {
    const files = unzipSync(buf, { filter: f => /^(word\/document|xl\/(sharedStrings|workbook|worksheets\/sheet\d+))\.xml$/.test(f.name) });
    const t = /\.docx$/i.test(fileName) ? docxText(files) : xlsxText(files);
    if (!t.trim()) return null;
    return t.length > MAX_CHARS ? `${t.slice(0, MAX_CHARS)}\n[...dipotong, dokumen terlalu panjang]` : t;
  } catch { return null; }
}
