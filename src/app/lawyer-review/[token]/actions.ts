"use server";
import { headers } from "next/headers";
import { z } from "zod";
import { recordLawyerDecision, saveLawyerWork } from "@/lib/documents/lawyer-review";
import { rateLimit } from "@/lib/rate-limit";
import type { ReviewWork } from "@/lib/review/edits";

const ip = async () => (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
const token = z.string().regex(/^[A-Za-z0-9_-]{40,60}$/);

/** Autosave of the lawyer's edits, highlights and comments. */
export async function saveLawyerWorkAction(t: string, work: ReviewWork): Promise<{ ok?: boolean; savedAt?: string; error?: string }> {
  if (!token.safeParse(t).success) return { error: "Invalid link." };
  if (!(await rateLimit(`lawyer-save:${await ip()}`, 240, 600))) return { error: "Saving too often — please wait a moment." };
  const r = await saveLawyerWork(t, work);
  return r.ok ? { ok: true, savedAt: r.savedAt } : { error: r.error };
}

const schema = z.object({
  token,
  lawyerName: z.string().trim().min(2).max(120),
  enrolment: z.string().trim().max(120).optional(),
  decision: z.enum(["approved", "changes_requested"]),
  work: z.unknown(),
});

export async function submitLawyerDecision(input: z.infer<typeof schema>): Promise<{ ok?: boolean; applied?: number; error?: string }> {
  if (!(await rateLimit(`lawyer-decide:${await ip()}`, 10, 600))) return { error: "Too many attempts. Please wait a few minutes." };
  const p = schema.safeParse(input);
  if (!p.success) return { error: "Please enter your name." };
  const r = await recordLawyerDecision(p.data.token, p.data);
  return r.ok ? { ok: true, applied: r.applied } : { error: r.error };
}
