import "server-only";
import { z } from "zod";

/**
 * Server environment, validated once at first use. A missing or malformed
 * secret fails loudly at startup instead of silently at payment time.
 */
const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  NEXT_PUBLIC_APP_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(20),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(20),
  FORM_DATA_KEY: z.string().refine((v) => Buffer.from(v, "base64").length === 32, "must be 32 bytes, base64"),
  FORM_DATA_KEY_PREVIOUS: z.string().optional().default(""),
  PAYMENT_PROVIDER: z.enum(["none", "whop", "safepay", "manual_test"]).default("none"),
  SAFEPAY_ENV: z.enum(["sandbox", "production"]).default("sandbox"),
  SAFEPAY_SECRET_KEY: z.string().optional().default(""),
  SAFEPAY_WEBHOOK_SECRET: z.string().optional().default(""),
  SAFEPAY_PLAN_ID: z.string().optional().default(""),
  // Public key (merchant_api_key): needed for one-off payments such as the paid lawyer review.
  SAFEPAY_PUBLIC_KEY: z.string().optional().default(""),
  WHOP_ENV: z.enum(["sandbox", "production"]).default("production"),
  WHOP_API_KEY: z.string().optional().default(""),
  WHOP_WEBHOOK_SECRET: z.string().optional().default(""),
  WHOP_PLAN_ID: z.string().optional().default(""),
  CRON_SECRET: z.string().min(16),
  PDF_ENGINE: z.enum(["gotenberg", "playwright"]).default("gotenberg"),
  // An empty value in a hosting panel means "not set".
  GOTENBERG_URL: z.preprocess((v) => (v === "" ? undefined : v), z.string().url().optional()),
  GOTENBERG_AUTH: z.string().optional(),
  URDU_FONT_PATH: z.string().default("./public/fonts/NotoNastaliqUrdu-Regular.ttf"),
  LATIN_FONT_PATH: z.string().default("./public/fonts/NotoSerif-Regular.ttf"),
  DOCUMENTS_BUCKET: z.string().default("generated-documents"),
}).superRefine((env, ctx) => {
  if (env.PAYMENT_PROVIDER === "whop" && (!env.WHOP_API_KEY || !env.WHOP_WEBHOOK_SECRET)) {
    ctx.addIssue({ code: "custom", path: ["WHOP_API_KEY"], message: "WHOP_API_KEY and WHOP_WEBHOOK_SECRET are required (plan id: env or Admin → Pricing)" });
  }
  if (env.WHOP_PLAN_ID && !env.WHOP_PLAN_ID.startsWith("plan_")) {
    ctx.addIssue({ code: "custom", path: ["WHOP_PLAN_ID"], message: "must be a Whop plan id (starts with plan_)" });
  }
  if (env.NODE_ENV === "production" && env.PAYMENT_PROVIDER === "manual_test") {
    ctx.addIssue({ code: "custom", path: ["PAYMENT_PROVIDER"], message: "manual_test provider is not allowed in production" });
  }
  if (env.PAYMENT_PROVIDER === "safepay" && (!env.SAFEPAY_SECRET_KEY || !env.SAFEPAY_WEBHOOK_SECRET)) {
    ctx.addIssue({ code: "custom", path: ["SAFEPAY_SECRET_KEY"], message: "SAFEPAY_SECRET_KEY and SAFEPAY_WEBHOOK_SECRET are required (plan id: env or Admin → Pricing)" });
  }
});

let cached: z.infer<typeof schema> | undefined;
export function env() {
  if (!cached) {
    const parsed = schema.safeParse(process.env);
    if (!parsed.success) {
      // Print variable names only — never values.
      const names = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
      throw new Error(`Invalid server environment: ${names}`);
    }
    cached = parsed.data;
  }
  return cached;
}
