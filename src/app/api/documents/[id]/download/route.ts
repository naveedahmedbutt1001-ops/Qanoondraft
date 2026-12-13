import { siteUrl } from "@/lib/site-url";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { downloadFile, previewHtml, wordFile } from "@/lib/documents/service";
import { PAPER, type PaperLayout } from "@/lib/engine/render/html";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Streams a stored file to its owner. Files never have public URLs; the
 * document id is a UUID, and ownership is checked on every request.
 *   ?format=pdf | docx | print   (print = print-friendly HTML view)
 *   &paper=stamp-legal | stamp-a4 | plain-a4   (print view and Word; default stamp paper, Legal)
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const format = req.nextUrl.searchParams.get("format") ?? "pdf";
  const p = req.nextUrl.searchParams.get("paper");
  const paper: PaperLayout = p && p in PAPER ? (p as PaperLayout) : "stamp-legal";
  const db = await supabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  if (format === "print") {
    const html = await previewHtml(db, user.id, id, paper);
    if (!html) return NextResponse.json({ error: "not found" }, { status: 404 });
    const printable = html.replace(/<body([^>]*)>/, `<body$1>${printBar(id, paper)}`)
      .replace("</body>", "<script>window.addEventListener('load',()=>setTimeout(()=>window.print(),300))</script></body>");
    return new NextResponse(printable, {
      headers: {
        "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store",
        // Own minimal CSP for this standalone page: inline styles + the one print script.
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; font-src data:; script-src 'unsafe-inline'",
      },
    });
  }
  if (format !== "pdf" && format !== "docx") return NextResponse.json({ error: "bad format" }, { status: 400 });

  // Word is made on request, so it always has the current wording and the chosen paper layout.
  const file = format === "docx" ? (await wordFile(db, user.id, id, paper)) ?? await downloadFile(db, user.id, id, format)
    : await downloadFile(db, user.id, id, format);
  // No stored PDF (PDF service was unavailable when it was made): offer the print view,
  // where the browser's "Save as PDF" produces the same layout. Ownership is checked there.
  if (!file && format === "pdf") return NextResponse.redirect(siteUrl(`/api/documents/${id}/download?format=print`, req), 303);
  if (!file) return NextResponse.json({ error: "not found" }, { status: 404 });
  const safe = file.title.replace(/[^\p{L}\p{N} ._-]+/gu, "").trim().slice(0, 100) || "document";
  return new NextResponse(Buffer.from(file.bytes), {
    headers: {
      "Content-Type": format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="document.${format}"; filename*=UTF-8''${encodeURIComponent(`${safe}.${format}`)}`,
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/** Screen-only bar above the print view: paper choice and printer tips. Never printed. */
function printBar(id: string, paper: PaperLayout) {
  const links = (Object.keys(PAPER) as PaperLayout[]).map((k) => k === paper
    ? `<b>${PAPER[k].label}</b>`
    : `<a href="/api/documents/${id}/download?format=print&amp;paper=${k}">${PAPER[k].label}</a>`).join(" · ");
  const p = PAPER[paper];
  const tip = paper.startsWith("stamp")
    ? `Put the stamp paper in the printer with the stamp at the top. Page 1 starts below the stamp; continue on plain ${p.size === "legal" ? "Legal" : "A4"} sheets.`
    : "Prints on plain A4 paper.";
  return `<div class="printbar" dir="ltr"><style>@media print{.printbar{display:none!important}}.printbar{font:13px system-ui,sans-serif;background:#f3f5f9;border:1px solid #d6dbe6;border-radius:8px;padding:10px 12px;margin:0 0 18px;color:#1c2b4a;line-height:1.6;text-align:left}.printbar a{color:#1c2b4a}</style>`
    + `<div>Paper: ${links}</div><div>${tip} In the print dialog choose paper size <b>${p.size === "legal" ? "Legal" : "A4"}</b>, margins <b>Default</b>, and untick <b>Headers and footers</b>.</div></div>`;
}
