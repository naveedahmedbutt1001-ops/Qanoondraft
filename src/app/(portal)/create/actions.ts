"use server";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { getAccount } from "@/lib/account";
import { generateDocuments, saveDraft, type GenerateResult } from "@/lib/documents/service";
import { rateLimit } from "@/lib/rate-limit";
import { DISCLAIMER_VERSION } from "@/lib/legal-copy";
import type { FormData, Lang } from "@/lib/engine";
import { getSettings } from "@/lib/settings";

export async function saveDraftAction(input: {
  draftId: string | null; versionId: string; documentId: string; title: string; data: FormData; step: number;
}): Promise<{ draftId?: string; error?: string }> {
  const { user } = await getAccount();
  if (!(await rateLimit(`draft:${user.id}`, 120, 600))) return { error: "Saving too often — please wait a moment." };
  try {
    const draftId = await saveDraft(await supabaseServer(), user.id, input);
    return { draftId };
  } catch {
    return { error: "Couldn't save your draft." };
  }
}

export async function generateAction(input: {
  versionId: string; data: FormData; languages: Lang[]; draftId: string | null; acceptDisclaimer: boolean;
}): Promise<GenerateResult> {
  const account = await getAccount();
  if (account.suspended) return { ok: false, reason: "not_entitled", message: "Your account is suspended." };
  const { generation_rate_per_hour } = await getSettings();
  if (!(await rateLimit(`generate:${account.user.id}`, Math.max(1, Number(generation_rate_per_hour) || 20), 3600))) {
    return { ok: false, reason: "failed", message: "You've generated many documents in the last hour. Please try again later." };
  }
  // The disclaimer must be acknowledged before the first document.
  if (!account.profile?.disclaimer_accepted_at) {
    if (!input.acceptDisclaimer) return { ok: false, reason: "invalid", message: "Please acknowledge the disclaimer." };
    await supabaseAdmin().from("user_profiles")
      .update({ disclaimer_accepted_at: new Date().toISOString(), disclaimer_version: DISCLAIMER_VERSION })
      .eq("id", account.user.id);
  }
  return generateDocuments(await supabaseServer(), account.user.id, input);
}
