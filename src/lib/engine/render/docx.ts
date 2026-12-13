import {
  AlignmentType, Document, Footer, Packer, PageNumber, Paragraph, TextRun,
} from "docx";
import type { DocumentModel } from "../types";
import { DEFAULT_LATIN_FONT, DEFAULT_URDU_FONT } from "./html";

/**
 * Editable DOCX output.
 *
 * Urdu: paragraphs are marked bidirectional and runs right-to-left, with the
 * complex-script font and size set (Word uses the "cs" properties for Arabic
 * script). Word shapes Nastaliq itself, so the DOCX holds real Unicode text.
 * If the font file is supplied it is embedded, so the document renders the
 * same on machines without Noto Nastaliq Urdu installed.
 */
export interface DocxOptions {
  urduFont?: { family: string; data?: Uint8Array };
  latinFont?: { family: string };
}

const HALF_POINTS = (pt: number) => pt * 2;

export async function renderDocx(doc: DocumentModel, opts: DocxOptions = {}): Promise<Uint8Array> {
  const rtl = doc.dir === "rtl";
  const urdu = opts.urduFont?.family ?? DEFAULT_URDU_FONT;
  const latin = opts.latinFont?.family ?? DEFAULT_LATIN_FONT;
  const size = HALF_POINTS(rtl ? 14 : 12);
  const font = rtl ? { ascii: latin, hAnsi: latin, cs: urdu, eastAsia: latin } : latin;

  const run = (text: string, extra: Partial<{ bold: boolean; size: number; allCaps: boolean; color: string }> = {}) =>
    new TextRun({
      text,
      font,
      size: extra.size ?? size,
      sizeComplexScript: extra.size ?? size,
      bold: extra.bold,
      boldComplexScript: extra.bold,
      allCaps: extra.allCaps,
      color: extra.color,
      rightToLeft: rtl,
      language: rtl ? { bidirectional: "ur-PK" } : { value: "en-PK" },
    });

  /** Keep user line breaks as soft breaks within a paragraph. */
  const runs = (text: string, extra = {}) =>
    text.split("\n").map((line, i) =>
      i === 0 ? run(line, extra) : new TextRun({ text: line, font, size, sizeComplexScript: size, rightToLeft: rtl, bold: (extra as { bold?: boolean }).bold, boldComplexScript: (extra as { bold?: boolean }).bold, break: 1 }));

  const spacing = { after: 160, line: rtl ? 400 : 320 };
  const justify = rtl ? AlignmentType.BOTH : AlignmentType.JUSTIFIED;
  const children: Paragraph[] = [];

  if (doc.watermark) {
    children.push(new Paragraph({
      bidirectional: rtl, alignment: AlignmentType.CENTER, spacing: { after: 240 },
      children: [run(doc.watermark, { bold: true, color: "C00000" })],
    }));
  }

  for (const b of doc.blocks) {
    if (b.kind === "title") {
      children.push(new Paragraph({
        bidirectional: rtl, alignment: AlignmentType.CENTER, spacing: { after: 360 },
        children: [run(b.text, { bold: true, size: HALF_POINTS(rtl ? 20 : 16), allCaps: !rtl })],
      }));
    } else if (b.kind === "heading") {
      children.push(new Paragraph({
        bidirectional: rtl, alignment: AlignmentType.CENTER, spacing: { after: 240, line: spacing.line },
        children: runs(b.text, { bold: true }),
      }));
    } else if (b.number !== undefined) {
      // Hanging-indent numbered clause. Numbers are literal text so the
      // document stays tied to the clause numbering shown in the preview.
      const label = rtl ? String(b.number).replace(/\d/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[+d]) : String(b.number);
      children.push(new Paragraph({
        bidirectional: rtl, alignment: justify, spacing,
        indent: { start: 567, hanging: 567 },
        children: [run(`${label}.\t`, { bold: true }), ...runs(b.text)],
      }));
    } else if (b.kind === "signature_block" || b.kind === "witness_block") {
      children.push(new Paragraph({
        bidirectional: rtl, spacing: { before: 480, after: 160, line: spacing.line }, keepLines: true,
        children: runs(b.text),
      }));
    } else {
      children.push(new Paragraph({ bidirectional: rtl, alignment: justify, spacing, children: runs(b.text) }));
    }
  }

  children.push(new Paragraph({
    bidirectional: rtl, spacing: { before: 480 },
    border: { top: { style: "single", size: 4, color: "BBBBBB", space: 6 } },
    children: [run(doc.footerNote, { size: HALF_POINTS(9), color: "555555" })],
  }));

  const pageLabel = rtl ? "صفحہ " : "Page ";
  const document = new Document({
    creator: "Legal drafting platform",
    title: doc.title,
    description: `Template v${doc.meta.versionNumber} (${doc.meta.versionId})`,
    fonts: opts.urduFont?.data && rtl
      ? [{ name: urdu, data: Buffer.from(opts.urduFont.data), characterSet: "00" as never }]
      : undefined,
    styles: { default: { document: { run: { font, size, sizeComplexScript: size, rightToLeft: rtl } } } },
    sections: [{
      properties: {
        page: { margin: { top: 1418, bottom: 1247, left: 1247, right: 1247 } },  // 25/22 mm
      },
      footers: {
        default: new Footer({
          children: [new Paragraph({
            alignment: AlignmentType.CENTER, bidirectional: rtl,
            children: [
              new TextRun({ text: pageLabel, font, size: 16, rightToLeft: rtl }),
              new TextRun({ children: [PageNumber.CURRENT], font, size: 16 }),
              new TextRun({ text: " / ", font, size: 16 }),
              new TextRun({ children: [PageNumber.TOTAL_PAGES], font, size: 16 }),
            ],
          })],
        }),
      },
      children,
    }],
  });
  return new Uint8Array(await Packer.toBuffer(document));
}
