import { NextResponse, type NextRequest } from "next/server";
import { lawyerDownload } from "@/lib/documents/lawyer-review";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** File downloads for the reviewing lawyer; authorised by the link token only. */
export async function GET(req: NextRequest, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!(await rateLimit(`lawyer-dl:${ip}`, 30, 600))) return NextResponse.json({ error: "too many requests" }, { status: 429 });
  let format: "pdf" | "docx" = req.nextUrl.searchParams.get("format") === "docx" ? "docx" : "pdf";
  let file = await lawyerDownload(token, format);
  if (!file && format === "pdf") { format = "docx"; file = await lawyerDownload(token, format); }   // no PDF stored: send the Word file
  if (!file) return NextResponse.json({ error: "not found" }, { status: 404 });
  const safe = file.title.replace(/[^\p{L}\p{N} ._-]+/gu, "").trim().slice(0, 100) || "draft";
  return new NextResponse(Buffer.from(file.bytes), {
    headers: {
      "Content-Type": format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="draft.${format}"; filename*=UTF-8''${encodeURIComponent(`${safe}.${format}`)}`,
      "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex",
    },
  });
}
