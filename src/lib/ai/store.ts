import "server-only";
import { env } from "@/lib/env";
import { decryptJson, encryptJson, keyring } from "@/lib/crypto";
import { supabaseAdmin } from "@/lib/supabase/server";
import { complete, extractJson, type AiConnection, type AiKind } from "./client";

/**
 * AI connections (API keys) added in Admin → AI. Keys are encrypted with the
 * app's FORM_DATA_KEY (AES-256-GCM, bound to the purpose "ai-provider") and
 * stored in a table with no API access; the browser only ever sees the last 4 characters.
 */
const AAD = "ai-provider";
const ring = () => keyring(env().FORM_DATA_KEY, env().FORM_DATA_KEY_PREVIOUS || undefined);

export interface ConnectionRow {
  id: string; label: string; kind: AiKind; base_url: string | null; model: string; key_hint: string | null;
  is_default: boolean; is_active: boolean; last_test_at: string | null; last_test_ok: boolean | null; created_at: string;
}

export async function listConnections(): Promise<ConnectionRow[]> {
  const { data } = await supabaseAdmin().from("ai_providers")
    .select("id,label,kind,base_url,model,key_hint,is_default,is_active,last_test_at,last_test_ok,created_at").order("created_at");
  return (data ?? []) as ConnectionRow[];
}

export async function saveConnection(userId: string, input: {
  id?: string; label: string; kind: AiKind; baseUrl?: string; model: string; apiKey?: string; isActive: boolean;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const db = supabaseAdmin();
  const row: Record<string, unknown> = {
    label: input.label, kind: input.kind, model: input.model, is_active: input.isActive,
    base_url: input.kind === "openai_compatible" ? input.baseUrl || null : null, updated_at: new Date().toISOString(),
  };
  if (input.apiKey) {
    row.api_key_ciphertext = encryptJson({ k: input.apiKey }, ring(), AAD);
    row.key_hint = input.apiKey.slice(-4);
    row.last_test_at = null; row.last_test_ok = null;
  }
  if (input.id) {
    const { error } = await db.from("ai_providers").update(row).eq("id", input.id);
    if (error) return { ok: false, error: error.message };
    await audit(userId, "ai.connection_updated", input.id, { label: input.label, kind: input.kind, model: input.model, key_changed: !!input.apiKey });
    return { ok: true, id: input.id };
  }
  if (!input.apiKey) return { ok: false, error: "Paste the API key." };
  const { count } = await db.from("ai_providers").select("id", { count: "exact", head: true });
  const { data, error } = await db.from("ai_providers").insert({ ...row, created_by: userId, is_default: !count }).select("id").single();
  if (error || !data) return { ok: false, error: error?.message ?? "Could not save." };
  await audit(userId, "ai.connection_added", data.id, { label: input.label, kind: input.kind, model: input.model });
  return { ok: true, id: data.id };
}

export async function makeDefault(userId: string, id: string) {
  const db = supabaseAdmin();
  await db.from("ai_providers").update({ is_default: false }).eq("is_default", true);
  await db.from("ai_providers").update({ is_default: true, is_active: true }).eq("id", id);
  await audit(userId, "ai.connection_default", id, {});
}

export async function deleteConnection(userId: string, id: string) {
  const db = supabaseAdmin();
  const { data } = await db.from("ai_providers").select("is_default").eq("id", id).maybeSingle();
  await db.from("ai_providers").delete().eq("id", id);
  if (data?.is_default) {
    const { data: next } = await db.from("ai_providers").select("id").eq("is_active", true).order("created_at").limit(1).maybeSingle();
    if (next) await db.from("ai_providers").update({ is_default: true }).eq("id", next.id);
  }
  await audit(userId, "ai.connection_deleted", id, {});
}

/** The connection to use: the default if active, else the oldest active one. */
export async function activeConnection(id?: string): Promise<{ id: string; label: string; conn: AiConnection } | null> {
  let q = supabaseAdmin().from("ai_providers").select("id,label,kind,base_url,model,api_key_ciphertext").eq("is_active", true);
  q = id ? q.eq("id", id) : q.order("is_default", { ascending: false }).order("created_at");
  const { data } = await q.limit(1).maybeSingle();
  if (!data) return null;
  const { k } = decryptJson<{ k: string }>(data.api_key_ciphertext, ring(), AAD);
  return { id: data.id, label: data.label, conn: { kind: data.kind as AiKind, model: data.model, baseUrl: data.base_url, apiKey: k } };
}

export async function testConnection(userId: string, id: string): Promise<{ ok: boolean; message: string }> {
  const c = await activeConnection(id).catch(() => null);
  if (!c) return { ok: false, message: "Connection not found or switched off." };
  let ok = false, message: string;
  try {
    const out = await complete(c.conn, { system: "Reply with JSON only.", user: 'Return exactly {"ok": true}', json: true, maxTokens: 200, timeoutMs: 45_000 });
    ok = extractJson<{ ok?: boolean }>(out).ok === true;
    message = ok ? `Connected — ${c.conn.model} answered.` : "The service answered, but not as expected. Check the model name.";
  } catch (e) {
    message = e instanceof Error ? e.message : "Could not connect.";
  }
  await supabaseAdmin().from("ai_providers").update({ last_test_at: new Date().toISOString(), last_test_ok: ok }).eq("id", id);
  await logUse({ userId, kind: "test", providerId: id, ok, error: ok ? undefined : message });
  return { ok, message };
}

export async function logUse(e: { userId: string | null; kind: "admin_template" | "user_document" | "test"; providerId?: string; categoryId?: string;
  documentId?: string; ok: boolean; inChars?: number; outChars?: number; error?: string }) {
  await supabaseAdmin().from("ai_generations").insert({
    user_id: e.userId, kind: e.kind, provider_id: e.providerId ?? null, category_id: e.categoryId ?? null, document_id: e.documentId ?? null,
    status: e.ok ? "ok" : "error", input_chars: e.inChars ?? null, output_chars: e.outChars ?? null, error: e.error?.slice(0, 500) ?? null,
  });
}

async function audit(actor: string, action: string, id: string, metadata: Record<string, unknown>) {
  await supabaseAdmin().from("audit_logs").insert({ actor_id: actor, action, entity_type: "ai_provider", entity_id: id, metadata });
}
