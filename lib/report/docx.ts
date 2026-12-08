import {
  AlignmentType, BorderStyle, Document, Footer, Header, HeadingLevel, ImageRun, Packer, PageNumber,
  Paragraph, ShadingType, Table, TableCell, TableLayoutType, TableOfContents, TableRow, TextRun, WidthType,
  type IParagraphOptions, type ParagraphChild,
} from "docx";
import type { SupabaseClient } from "@supabase/supabase-js";
import { STORAGE_BUCKET } from "@/lib/labels";
import { KEIHAI_LOGO_PNG_BASE64, KEIHAI_LOGO_SIZE } from "@/lib/report/logo";
import { parseMarkup, splitPlaceholders } from "@/lib/report/markup";
import { COMPANY, reportDateLabel, type NumberedPhoto, type ReportBundle } from "@/lib/report/bundle";

const NAVY = "173A5C";
const MUTED = "506775";
const LINE = "C9D1D7";
const ZEBRA = "F1F4F6";
const FONT = "Times New Roman";
const CONTENT_PX = 650; // lebar area isi A4 (margin 19 mm) dalam piksel 96 dpi
const MM = 56.7; // twip per mm

const logo = () => Buffer.from(KEIHAI_LOGO_PNG_BASE64, "base64");

function runs(text: string, opts: { bold?: boolean; size?: number; color?: string } = {}): TextRun[] {
  return splitPlaceholders(text).map(p => new TextRun({
    text: p.text, bold: opts.bold, size: opts.size, color: p.placeholder ? "8A6100" : opts.color,
    highlight: p.placeholder ? "yellow" : undefined, font: FONT,
  }));
}

const border = { style: BorderStyle.SINGLE, size: 4, color: LINE };
const borders = { top: border, bottom: border, left: border, right: border };
const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
const noBorders = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };

function dataTable(header: string[], rows: string[][]): Table {
  const cols = Math.max(1, header.length);
  const cell = (text: string, head: boolean, zebra: boolean) => new TableCell({
    borders,
    shading: head ? { type: ShadingType.CLEAR, fill: NAVY, color: "auto" } : zebra ? { type: ShadingType.CLEAR, fill: ZEBRA, color: "auto" } : undefined,
    margins: { top: 60, bottom: 60, left: 110, right: 110 },
    width: { size: 100 / cols, type: WidthType.PERCENTAGE },
    children: [new Paragraph({ children: runs(text, { bold: head, size: 21, color: head ? "FFFFFF" : undefined }) })],
  });
  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({ tableHeader: true, children: header.map(h => cell(h, true, false)) }),
      ...rows.map((r, i) => new TableRow({ cantSplit: true, children: r.map(c => cell(c, false, i % 2 === 1)) })),
    ],
  });
}

function bodyBlocks(source: string): (Paragraph | Table)[] {
  const out: (Paragraph | Table)[] = [];
  const para = (children: ParagraphChild[], o: IParagraphOptions = {}) =>
    new Paragraph({ children, spacing: { after: 120, line: 360 }, alignment: AlignmentType.JUSTIFIED, ...o });
  for (const b of parseMarkup(source)) {
    if (b.type === "heading") out.push(new Paragraph({ heading: HeadingLevel.HEADING_2, children: runs(b.text, { bold: true, size: 26, color: NAVY }), spacing: { before: 240, after: 120 } }));
    else if (b.type === "paragraph") out.push(para(runs(b.text, { size: 24 })));
    else if (b.type === "bullets") b.items.forEach(t => out.push(para(runs(t, { size: 24 }), { bullet: { level: 0 }, spacing: { after: 60, line: 340 } })));
    else if (b.type === "callout") out.push(new Paragraph({
      children: runs(b.text, { size: 22 }), shading: { type: ShadingType.CLEAR, fill: "EEF3F6", color: "auto" },
      border: { left: { style: BorderStyle.SINGLE, size: 18, color: NAVY, space: 6 } }, spacing: { before: 120, after: 160 },
    }));
    else if (b.type === "table" && b.header.length) { out.push(dataTable(b.header, b.rows)); out.push(new Paragraph({ spacing: { after: 120 }, children: [] })); }
  }
  return out;
}

async function download(supabase: SupabaseClient, path: string): Promise<Buffer | null> {
  const { data } = await supabase.storage.from(STORAGE_BUCKET).download(path);
  return data ? Buffer.from(await data.arrayBuffer()) : null;
}

function imageType(path: string): "jpg" | "png" {
  return /\.png$/i.test(path) ? "png" : "jpg";
}

function fit(p: NumberedPhoto, maxW: number, maxH: number) {
  const w = p.width || 4, h = p.height || 3;
  const scale = Math.min(maxW / w, maxH / h);
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
}

async function photoTable(supabase: SupabaseClient, photos: NumberedPhoto[]): Promise<Table> {
  const images = await Promise.all(photos.map(p => download(supabase, p.storage_path)));
  const cell = (p: NumberedPhoto | undefined, img: Buffer | null | undefined) => new TableCell({
    borders: noBorders, width: { size: 50, type: WidthType.PERCENTAGE }, margins: { top: 80, bottom: 160, left: 60, right: 60 },
    children: p ? [
      new Paragraph({ alignment: AlignmentType.CENTER, children: img
        ? [new ImageRun({ type: imageType(p.storage_path), data: img, transformation: fit(p, 300, 225) })]
        : runs("[photo unavailable]") }),
      new Paragraph({ spacing: { before: 60 }, children: runs(`${p.label} · ${p.caption_title || "[caption title]"}`, { bold: true, size: 22 }) }),
      new Paragraph({ children: runs(p.caption_desc || "[caption description]", { size: 21 }) }),
    ] : [new Paragraph({ children: [] })],
  });
  const rows: TableRow[] = [];
  for (let i = 0; i < photos.length; i += 2) {
    rows.push(new TableRow({ cantSplit: true, children: [cell(photos[i], images[i]), cell(photos[i + 1], images[i + 1])] }));
  }
  return new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, layout: TableLayoutType.FIXED, borders: noBorders, rows });
}

function header(docNo: string): Header {
  return new Header({ children: [
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE }, borders: noBorders, layout: TableLayoutType.FIXED,
      rows: [new TableRow({ children: [
        new TableCell({ borders: noBorders, width: { size: 40, type: WidthType.PERCENTAGE }, children: [new Paragraph({ children: [
          new ImageRun({ type: "png", data: logo(), transformation: { width: 138, height: Math.round(138 * KEIHAI_LOGO_SIZE.height / KEIHAI_LOGO_SIZE.width) } }),
        ] })] }),
        new TableCell({ borders: noBorders, width: { size: 60, type: WidthType.PERCENTAGE }, children: [
          new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: "PROJECT COMPLETION REPORT", bold: true, size: 18, color: "17365B", font: "Arial" })] }),
          new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `Document No.: ${docNo}`, size: 18, color: "172331", font: "Arial" })] }),
        ] }),
      ] })],
    }),
    new Paragraph({ border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: "25204D", space: 1 } }, children: [] }),
  ] });
}

function footer(): Footer {
  const t = (text: string) => new TextRun({ text, size: 14, color: MUTED, font: "Arial" });
  return new Footer({ children: [new Table({
    width: { size: 100, type: WidthType.PERCENTAGE }, layout: TableLayoutType.FIXED,
    borders: { ...noBorders, top: { style: BorderStyle.SINGLE, size: 5, color: "627785" } },
    rows: [new TableRow({ children: [
      new TableCell({ borders: noBorders, width: { size: 55, type: WidthType.PERCENTAGE }, children: [
        new Paragraph({ spacing: { before: 60 }, children: [t(COMPANY.office)] }), new Paragraph({ children: [t(COMPANY.warehouse)] }),
      ] }),
      new TableCell({ borders: noBorders, width: { size: 45, type: WidthType.PERCENTAGE }, children: [
        new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 60 }, children: [
          t("DO NOT COPY OR DISTRIBUTE | Page "),
          new TextRun({ children: [PageNumber.CURRENT], size: 14, color: MUTED, font: "Arial" }),
          t(" of "),
          new TextRun({ children: [PageNumber.TOTAL_PAGES_IN_SECTION], size: 14, color: MUTED, font: "Arial" }),
        ] }),
        new Paragraph({ alignment: AlignmentType.RIGHT, children: [t(`© ${new Date().getFullYear()} ${COMPANY.name}. All Rights Reserved.`)] }),
      ] }),
    ] })],
  })] });
}

export async function buildReportDocx(supabase: SupabaseClient, bundle: ReportBundle): Promise<Buffer> {
  const { project: p, report: r, sections, cover } = bundle;
  const docNo = r.doc_no || "[assigned document no.]";
  const coverImg = cover ? await download(supabase, cover.storage_path) : null;
  const center = (children: ParagraphChild[], after = 120) => new Paragraph({ alignment: AlignmentType.LEFT, spacing: { after }, children });

  const coverChildren: Paragraph[] = [
    center([new ImageRun({ type: "png", data: logo(), transformation: { width: 200, height: Math.round(200 * KEIHAI_LOGO_SIZE.height / KEIHAI_LOGO_SIZE.width) } })], 480),
    center([new TextRun({ text: "PROJECT COMPLETION REPORT", font: "Arial", size: 18, color: MUTED, characterSpacing: 40 })], 240),
  ];
  if (cover && coverImg) coverChildren.push(new Paragraph({ alignment: AlignmentType.CENTER, spacing: { after: 300 }, children: [new ImageRun({ type: imageType(cover.storage_path), data: coverImg, transformation: fit(cover, CONTENT_PX, 400) })] }));
  coverChildren.push(
    center(runs(p.name, { bold: true, size: 46, color: NAVY }), 160),
    center(runs([p.customer_name, p.site_name].filter(Boolean).join(" · ") || "[customer · location]", { size: 24 }), 480),
    center(runs(`Prepared by ${COMPANY.name}`, { size: 22 }), 80),
    center(runs(`${r.reporting_period || "[reporting period]"} · Doc. No. ${docNo} · Rev. ${r.revision} · ${reportDateLabel(r.report_date)}`, { size: 20, color: MUTED })),
  );

  const body: (Paragraph | Table | TableOfContents)[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, children: [new TextRun({ text: "Table of Contents", bold: true, size: 40, color: NAVY, font: FONT })], spacing: { after: 240 } }),
    new TableOfContents("Table of Contents", { hyperlink: true, headingStyleRange: "1-1" }),
    new Paragraph({ children: runs("Right-click the table and choose “Update Field” if page numbers are not shown.", { size: 18, color: MUTED }) }),
  ];
  for (const s of sections) {
    body.push(new Paragraph({
      heading: HeadingLevel.HEADING_1, pageBreakBefore: true, spacing: { after: 240 },
      children: [new TextRun({ text: `${s.no}  ${s.title}`, bold: true, size: 44, color: NAVY, font: FONT })],
    }));
    body.push(...(s.body.trim() ? bodyBlocks(s.body) : [new Paragraph({ children: runs("[section content]") })]));
    if (s.photos.length) body.push(await photoTable(supabase, s.photos));
  }

  const page = { size: { width: 11906, height: 16838 }, margin: { top: 30 * MM, bottom: 22 * MM, left: 19 * MM, right: 19 * MM, header: 10 * MM, footer: 8 * MM } };
  const doc = new Document({
    creator: COMPANY.name,
    title: `Project Completion Report – ${p.name}`,
    features: { updateFields: true },
    styles: {
      default: { document: { run: { font: FONT, size: 24 } } },
      paragraphStyles: [{ id: "Heading1", name: "Heading 1", basedOn: "Normal", next: "Normal", quickFormat: true, run: { font: FONT, bold: true, size: 44, color: NAVY } }],
    },
    sections: [
      { properties: { page: { ...page, margin: { ...page.margin, top: 20 * MM } } }, children: coverChildren },
      { properties: { page: { ...page, pageNumbers: { start: 1 } } }, headers: { default: header(docNo) }, footers: { default: footer() }, children: body },
    ],
  });
  return Packer.toBuffer(doc);
}
