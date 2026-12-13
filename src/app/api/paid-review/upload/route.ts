import { NextResponse, type NextRequest } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { ID_MAX_BYTES, storeIdFile } from "@/lib/paid-review";
import { rateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** One ID image or scan per request (JPG, PNG or PDF, up to 5 MB), stored privately. */
export async function POST(req: NextRequest) {
  const db = await supabaseServer();
  const { data: { user } } = await db.auth.getUser();
  if (!user) return NextResponse.json({ error: "Please sign in again." }, { status: 401 });
  if (!(await rateLimit(`id-upload:${user.id}`, 60, 3600))) return NextResponse.json({ error: "Too many uploads. Please try again later." }, { status: 429 });
  if (Number(req.headers.get("content-length") ?? 0) > ID_MAX_BYTES + 64 * 1024) return NextResponse.json({ error: "That file is larger than 5 MB." }, { status: 413 });
  const form = await req.formData().catch(() => null);
  const file = form?.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file received." }, { status: 400 });
  const r = await storeIdFile(user.id, new Uint8Array(await file.arrayBuffer()));
  return r.ok ? NextResponse.json({ ref: r.ref }) : NextResponse.json({ error: r.error }, { status: 400 });
}
