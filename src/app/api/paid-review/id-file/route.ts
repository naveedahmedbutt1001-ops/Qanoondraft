import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { readIdFile } from "@/lib/paid-review";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** An uploaded ID, for the customer who uploaded it or for staff (RLS decides). Never cached. */
export async function GET(req: NextRequest) {
  const db = await supabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "unauthenticated" }, { status: 401 });
  const side = req.nextUrl.searchParams.get("side") === "back" ? "back" : "front";
  const f = await readIdFile(db, req.nextUrl.searchParams.get("id") ?? "", side);
  if (!f) return NextResponse.json({ error: "not found" }, { status: 404 });
  await db.from("audit_logs").insert({ actor_id: user.id, action: "paid_review.id_viewed", entity_type: "paid_review_id", entity_id: req.nextUrl.searchParams.get("id") });
  return new NextResponse(Buffer.from(f.bytes), { headers: {
    "Content-Type": f.type, "Cache-Control": "private, no-store", "Content-Disposition": "inline",
    "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'",
  } });
}
