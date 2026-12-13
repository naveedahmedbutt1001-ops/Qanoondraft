import { NextResponse } from "next/server";
import { Document, HeadingLevel, Packer, Paragraph, TextRun, AlignmentType, LevelFormat } from "docx";
import { getAccount } from "@/lib/account";

export const runtime = "nodejs";

/** A ready-made example Word file showing admins how to mark up a template. */
export async function GET() {
  const account = await getAccount().catch(() => null);
  if (!account?.roles.some((r) => r === "super_admin" || r === "content_admin")) return NextResponse.json({ error: "not found" }, { status: 404 });

  const p = (text: string, opts: Record<string, unknown> = {}) => new Paragraph({ children: [new TextRun(text)], spacing: { after: 160 }, ...opts });
  const doc = new Document({
    numbering: { config: [{ reference: "clauses", levels: [{ level: 0, format: LevelFormat.DECIMAL, text: "%1.", alignment: AlignmentType.START }] }] },
    sections: [{ children: [
      new Paragraph({ heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, children: [new TextRun("AUTHORITY LETTER")] }),
      p("Date: {{letter_date|date}}"),
      p("I, {{principal_name}}, son/daughter of {{principal_father_name}}, holding CNIC No. {{principal_cnic}}, resident of {{principal_address}}, hereby authorise:"),
      p("{{agent_name}}, holding CNIC No. {{agent_cnic}}, to act on my behalf for the following purpose:"),
      new Paragraph({ heading: HeadingLevel.HEADING_1, children: [new TextRun("PURPOSE")] }),
      new Paragraph({ numbering: { reference: "clauses", level: 0 }, children: [new TextRun("To {{purpose}} at {{office_name}}.")] }),
      new Paragraph({ numbering: { reference: "clauses", level: 0 }, children: [new TextRun("This authority is valid until {{valid_until|date}}.")] }),
      new Paragraph({ numbering: { reference: "clauses", level: 0 }, children: [new TextRun("Any fee of Rs. {{fee_amount?|amount}} will be paid by me.")] }),
      p("____________________"),
      p("{{principal_name}} — Signature"),
    ] }],
  });
  const buf = await Packer.toBuffer(doc);
  return new NextResponse(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": 'attachment; filename="sample-template.docx"',
    },
  });
}
