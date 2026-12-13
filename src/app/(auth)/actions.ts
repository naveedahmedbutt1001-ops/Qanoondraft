"use server";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { z } from "zod";
import { supabaseAdmin, supabaseServer } from "@/lib/supabase/server";
import { rateLimit } from "@/lib/rate-limit";
import { DISCLAIMER_VERSION } from "@/lib/legal-copy";
import { logger } from "@/lib/logger";

export type FormState = { error?: string; fieldErrors?: Record<string, string>; message?: string };

const safeNext = (n: unknown) => (typeof n === "string" && n.startsWith("/") && !n.startsWith("//") ? n : "/dashboard");
const clientKey = async () => (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";

const registerSchema = z.object({
  full_name: z.string().trim().min(2, "Enter your full name").max(120),
  email: z.string().trim().toLowerCase().email("Enter a valid email address"),
  password: z.string()
    .min(10, "Use at least 10 characters")
    .regex(/[A-Za-z]/, "Include a letter")
    .regex(/[0-9]/, "Include a number"),
  accept: z.literal("on", { message: "Please accept the terms and the legal disclaimer" }),
});

export async function registerAction(_: FormState, form: FormData): Promise<FormState> {
  if (!(await rateLimit(`register:${await clientKey()}`, 5, 3600))) return { error: "Too many attempts. Please try again later." };
  const parsed = registerSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) {
    return { fieldErrors: Object.fromEntries(parsed.error.issues.map((i) => [String(i.path[0]), i.message])) };
  }
  const { full_name, email, password } = parsed.data;
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.signUp({
    email, password,
    options: {
      data: { full_name },
      emailRedirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/subscription`,
    },
  });
  if (error) {
    logger.warn("auth.register_failed", { code: error.code });
    // Same message whether or not the email exists (no account enumeration).
    return { error: "We couldn't create your account. Check your details and try again." };
  }
  if (data.user) {
    await supabaseAdmin().from("user_profiles")
      .update({ disclaimer_accepted_at: new Date().toISOString(), disclaimer_version: DISCLAIMER_VERSION })
      .eq("id", data.user.id);
  }
  redirect("/verify-email");
}

const loginSchema = z.object({ email: z.string().trim().toLowerCase().email(), password: z.string().min(1) });

export async function loginAction(_: FormState, form: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { error: "Enter your email and password." };
  if (!(await rateLimit(`login:${parsed.data.email}`, 8, 900)) || !(await rateLimit(`login-ip:${await clientKey()}`, 30, 900))) {
    return { error: "Too many sign-in attempts. Please wait 15 minutes." };
  }
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithPassword(parsed.data);
  if (error) {
    if (error.code === "email_not_confirmed") return { error: "Please verify your email first — check your inbox for the link." };
    return { error: "Incorrect email or password." };
  }
  redirect(safeNext(form.get("next")));
}

export async function logoutAction() {
  const supabase = await supabaseServer();
  await supabase.auth.signOut();
  redirect("/");
}

export async function resetRequestAction(_: FormState, form: FormData): Promise<FormState> {
  const email = z.string().email().safeParse(String(form.get("email") ?? "").trim().toLowerCase());
  if (!email.success) return { error: "Enter a valid email address." };
  if (!(await rateLimit(`reset:${email.data}`, 3, 3600))) return { message: "If an account exists, we've sent a reset link." };
  const supabase = await supabaseServer();
  await supabase.auth.resetPasswordForEmail(email.data, { redirectTo: `${process.env.NEXT_PUBLIC_APP_URL}/auth/callback?next=/profile/password` });
  return { message: "If an account exists, we've sent a reset link." };
}
