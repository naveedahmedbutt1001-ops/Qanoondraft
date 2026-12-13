import {
  AlignmentType, Document, Footer, Packer, PageNumber, Paragraph, TextRun,
} from "docx";
import type { DocumentModel } from "../types";
import { DEFAULT_LATIN_FONT, DEFAULT_URDU_FONT, PAPER, type PaperLayout } from "./html";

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
  /** Printed layout (default: stamp paper, Legal size). */
  paper?: PaperLayout;
}

const MM = (mm: number) => Math.round((mm * 1440) / 25.4);   // twips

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
  const paper = PAPER[opts.paper ?? "stamp-legal"];

  // Stamp paper: page 1 starts below the printed stamp (Word has one top margin per
  // section, so the extra space is a spacer at the top of the first page).
  if (paper.firstTopMm > paper.topMm) {
    children.push(new Paragraph({ spacing: { before: MM(paper.firstTopMm - paper.topMm) - 240, after: 0, line: 240 }, children: [] }));
  }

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
        bidirectional: rtl, spacing: { before: 720, after: 160, line: rtl ? 480 : 400 }, keepLines: true,
        children: runs(b.text),
      }));
    } else {
      children.push(new Paragraph({ bidirectional: rtl, alignment: justify, spacing, children: runs(b.text) }));
    }
  }

  const pageLabel = rtl ? "صفحہ " : "Page ";
  const document = new Document({
    creator: "Legal drafting platform",
    title: doc.title,
    fonts: opts.urduFont?.data && rtl
      ? [{ name: urdu, data: Buffer.from(opts.urduFont.data), characterSet: "00" as never }]
      : undefined,
    styles: { default: { document: { run: { font, size, sizeComplexScript: size, rightToLeft: rtl } } } },
    sections: [{
      properties: {
        page: {
          size: paper.size === "legal" ? { width: MM(215.9), height: MM(355.6) } : { width: MM(210), height: MM(297) },
          // Binding margin on the side where lines start.
          margin: { top: MM(paper.topMm), bottom: MM(paper.bottomMm), left: MM(rtl ? paper.outerMm : paper.innerMm), right: MM(rtl ? paper.innerMm : paper.outerMm) },
        },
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
