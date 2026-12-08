// Format teks sederhana untuk isi laporan (mudah diedit di textarea):
//   ## Subjudul
//   - butir daftar
//   | Kolom A | Kolom B |      (baris pertama = header tabel)
//   > Catatan / callout
//   paragraf biasa dipisah baris kosong

export type Block =
  | { type: "heading"; text: string }
  | { type: "paragraph"; text: string }
  | { type: "bullets"; items: string[] }
  | { type: "table"; header: string[]; rows: string[][] }
  | { type: "callout"; text: string };

const splitRow = (line: string) =>
  line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim());

const isDivider = (cells: string[]) => cells.every(c => /^:?-{2,}:?$/.test(c));

export function parseMarkup(source: string): Block[] {
  const blocks: Block[] = [];
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  let i = 0;
  while (i < lines.length) {
    const line = lines[i].trim();
    if (!line) { i++; continue; }
    if (line.startsWith("#")) {
      blocks.push({ type: "heading", text: line.replace(/^#+\s*/, "") });
      i++;
    } else if (/^[-*•]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*•]\s+/.test(lines[i].trim())) items.push(lines[i++].trim().replace(/^[-*•]\s+/, ""));
      blocks.push({ type: "bullets", items });
    } else if (line.startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const cells = splitRow(lines[i++]);
        if (!isDivider(cells)) rows.push(cells);
      }
      const [header = [], ...body] = rows;
      const width = header.length;
      blocks.push({ type: "table", header, rows: body.map(r => Array.from({ length: width }, (_, k) => r[k] ?? "")) });
    } else if (line.startsWith(">")) {
      const parts: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith(">")) parts.push(lines[i++].trim().replace(/^>\s?/, ""));
      blocks.push({ type: "callout", text: parts.join(" ") });
    } else {
      const parts: string[] = [];
      while (i < lines.length && lines[i].trim() && !/^(#|[-*•]\s|\||>)/.test(lines[i].trim())) parts.push(lines[i++].trim());
      blocks.push({ type: "paragraph", text: parts.join(" ") });
    }
  }
  return blocks;
}

// Bagian teks yang berupa [placeholder], untuk ditandai di editor dan export.
export function splitPlaceholders(text: string): { text: string; placeholder: boolean }[] {
  return text.split(/(\[[^\]\n]{1,80}\])/g).filter(Boolean).map(t => ({ text: t, placeholder: /^\[[^\]]+\]$/.test(t) }));
}

export function findPlaceholders(texts: string[]): string[] {
  const set = new Set<string>();
  for (const t of texts) for (const m of t.matchAll(/\[[^\]\n]{1,80}\]/g)) set.add(m[0]);
  return [...set];
}
