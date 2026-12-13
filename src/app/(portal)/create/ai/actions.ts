"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAccount } from "@/lib/account";
import { supabaseServer } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { createAiDocument } from "@/lib/documents/ai-docs";

export type AiDraftState = { error?: string };

const schema = z.object({
  category: z.string().uuid("Choose a category."),
  language: z.enum(["en", "ur"]),
  title: z.string().trim().min(3, "Say what document you need, e.g. “Car sale agreement”.").max(120),
  description: z.string().trim().min(40, "Add more detail (at least a few sentences): who the parties are, what is agreed, amounts and dates.").max(6000),
  consent: z.string().optional().refine((v) => v === "on", "Please tick the box to confirm you understand."),
});

export async function aiDraftAction(_: AiDraftState, form: FormData): Promise<AiDraftState> {
  const account = await getAccount();
  if (account.suspended) return { error: "Your account is suspended." };
  const p = schema.safeParse(Object.fromEntries(form));
  if (!p.success) return { error: p.error.issues[0].message };
  if (!(await rateLimit(`ai-draft:${account.user.id}`, 5, 600))) return { error: "Please wait a few minutes before drafting again." };
  const r = await createAiDocument(await supabaseServer(), { id: account.user.id }, account.access,
    { categoryId: p.data.category, title: p.data.title, description: p.data.description, language: p.data.language });
  if (!r.ok) return { error: r.error };
  redirect(`/my-documents/${r.documentId}?created=1&ai=1`);
}
