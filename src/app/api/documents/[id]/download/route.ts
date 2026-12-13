import { siteUrl } from "@/lib/site-url";
import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { downloadFile, previewHtml } from "@/lib/documents/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Streams a stored file to its owner. Files never have public URLs; the
 * document id is a UUID, and ownership is checked on every request.
 *   ?format=pdf | docx | print   (print = print-friendly HTML view)
 */
export async function GET(req: NextRequest, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const format = req.nextUrl.searchParams.get("format") ?? "pdf";
  const db = await supabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });

  if (format === "print") {
    const html = await previewHtml(db, user.id, id);
    if (!html) return NextResponse.json({ error: "not found" }, { status: 404 });
    const printable = html.replace("</body>", "<script>window.addEventListener('load',()=>window.print())</script></body>");
    return new NextResponse(printable, {
      headers: {
        "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store",
        // Own minimal CSP for this standalone page: inline styles + the one print script.
        "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; font-src data:; script-src 'unsafe-inline'",
      },
    });
  }
  if (format !== "pdf" && format !== "docx") return NextResponse.json({ error: "bad format" }, { status: 400 });

  const file = await downloadFile(db, user.id, id, format);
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
