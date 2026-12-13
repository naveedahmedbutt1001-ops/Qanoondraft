import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { supabaseAdmin } from "@/lib/supabase/server";
import { getSettings } from "@/lib/settings";
import { env } from "@/lib/env";
import { purgeOldIdFiles } from "@/lib/paid-review";

export const runtime = "nodejs";

/**
 * Daily: expire lapsed subscriptions and delete drafts untouched for longer
 * than the configured retention period (drafts contain encrypted personal data).
 */
export async function GET(req: Request) {
  const got = Buffer.from(req.headers.get("authorization") ?? "");
  const want = Buffer.from(`Bearer ${env().CRON_SECRET}`);
  if (got.length !== want.length || !timingSafeEqual(got, want)) return NextResponse.json({ error: "unauthorised" }, { status: 401 });

  const db = supabaseAdmin();
  const { draft_retention_days } = await getSettings();
  const cutoff = new Date(Date.now() - Math.max(7, Number(draft_retention_days) || 180) * 86_400_000).toISOString();
  const [{ data: expired }, { count: drafts }] = await Promise.all([
    db.rpc("expire_lapsed_subscriptions"),
    db.from("saved_drafts").delete({ count: "exact" }).lt("updated_at", cutoff),
  ]);
  // ID card copies from finished paid-review orders are kept 30 days, then deleted.
  const idFilesDeleted = await purgeOldIdFiles();
  await db.from("audit_logs").insert({ action: "maintenance.ran", entity_type: "system", metadata: { expired, drafts_deleted: drafts, id_files_deleted: idFilesDeleted } });
  return NextResponse.json({ expired, draftsDeleted: drafts, idFilesDeleted });
}
