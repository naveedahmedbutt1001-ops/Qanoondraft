"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { supabaseServer } from "@/lib/supabase/server";
import { normalizePkMobile } from "@/lib/engine";

export type ProfileState = { ok?: boolean; error?: string };

const schema = z.object({
  full_name: z.string().trim().min(2).max(120),
  phone: z.string().trim().optional(),
  preferred_language: z.enum(["en", "ur"]),
});

export async function updateProfile(_: ProfileState, form: FormData): Promise<ProfileState> {
  const parsed = schema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Please check your name and language." };
  let phone: string | null = null;
  if (parsed.data.phone) {
    phone = normalizePkMobile(parsed.data.phone);
    if (!phone) return { error: "Enter a Pakistani mobile number, e.g. 0300-1234567." };
  }
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { error: "Please log in again." };
  // Column grants + RLS limit this to the user's own name/phone/language.
  const { error } = await supabase.from("user_profiles")
    .update({ full_name: parsed.data.full_name, phone, preferred_language: parsed.data.preferred_language })
    .eq("id", user.id);
  if (error) return { error: "Could not save your profile." };
  revalidatePath("/", "layout");
  return { ok: true };
}
