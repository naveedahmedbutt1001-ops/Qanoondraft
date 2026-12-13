/**
 * One small client for several AI providers, using plain fetch (no SDKs).
 *   openai             POST https://api.openai.com/v1/chat/completions
 *   anthropic          POST https://api.anthropic.com/v1/messages
 *   gemini             POST https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent
 *   openai_compatible  POST {base_url}/chat/completions   (OpenRouter, DeepSeek, Groq, Mistral, …)
 * Sampling parameters (temperature etc.) are not sent: several current models reject them.
 */

export type AiKind = "openai" | "anthropic" | "gemini" | "openai_compatible";
export interface AiConnection { kind: AiKind; model: string; apiKey: string; baseUrl?: string | null }
export interface AiRequest { system: string; user: string; json?: boolean; maxTokens?: number; timeoutMs?: number }
export class AiError extends Error {
  constructor(message: string, public status?: number) { super(message); }
}

export const MODEL_EXAMPLES: Record<AiKind, string> = {
  openai: "gpt-6.2-sol",
  anthropic: "claude-sonnet-5-5",
  gemini: "gemini-3.8-flash",
  openai_compatible: "deepseek-chat",
};
export const KIND_LABEL: Record<AiKind, string> = {
  openai: "OpenAI (ChatGPT)", anthropic: "Anthropic (Claude)", gemini: "Google (Gemini)", openai_compatible: "Other (OpenAI-compatible)",
};

async function post(url: string, headers: Record<string, string>, body: unknown, timeoutMs: number, fetchImpl: typeof fetch) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: ctrl.signal });
    const text = await res.text();
    if (!res.ok) {
      let msg = text.slice(0, 300);
      try { const j = JSON.parse(text); msg = j.error?.message ?? j.error ?? j.message ?? msg; } catch { /* not JSON */ }
      throw new AiError(`${res.status}: ${typeof msg === "string" ? msg : JSON.stringify(msg)}`.slice(0, 400), res.status);
    }
    return JSON.parse(text);
  } catch (e) {
    if (e instanceof AiError) throw e;
    if ((e as Error).name === "AbortError") throw new AiError("The AI service took too long to answer.");
    throw new AiError(`Could not reach the AI service: ${(e as Error).message}`);
  } finally {
    clearTimeout(t);
  }
}

/** Send one prompt and return the model's text. */
export async function complete(c: AiConnection, r: AiRequest, fetchImpl: typeof fetch = fetch): Promise<string> {
  const max = r.maxTokens ?? 8000;
  const timeout = r.timeoutMs ?? 180_000;
  if (c.kind === "anthropic") {
    const j = await post("https://api.anthropic.com/v1/messages",
      { "x-api-key": c.apiKey, "anthropic-version": "2023-06-01" },
      { model: c.model, max_tokens: max, system: r.system, messages: [{ role: "user", content: r.user }] }, timeout, fetchImpl);
    const text = (j.content ?? []).filter((b: { type: string }) => b.type === "text").map((b: { text: string }) => b.text).join("");
    if (j.stop_reason === "max_tokens") throw new AiError("The answer was cut off (too long). Try a shorter request.");
    return text;
  }
  if (c.kind === "gemini") {
    const j = await post(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(c.model)}:generateContent`,
      { "x-goog-api-key": c.apiKey },
      { systemInstruction: { parts: [{ text: r.system }] }, contents: [{ role: "user", parts: [{ text: r.user }] }],
        generationConfig: { maxOutputTokens: max, ...(r.json ? { responseMimeType: "application/json" } : {}) } }, timeout, fetchImpl);
    const cand = j.candidates?.[0];
    if (!cand) throw new AiError(j.promptFeedback?.blockReason ? `Blocked by the AI service (${j.promptFeedback.blockReason}).` : "The AI service returned no answer.");
    if (cand.finishReason === "MAX_TOKENS") throw new AiError("The answer was cut off (too long). Try a shorter request.");
    return (cand.content?.parts ?? []).map((p: { text?: string }) => p.text ?? "").join("");
  }
  // OpenAI and OpenAI-compatible chat completions
  const official = c.kind === "openai";
  const base = official ? "https://api.openai.com/v1" : (c.baseUrl ?? "").replace(/\/+$/, "");
  if (!base.startsWith("https://")) throw new AiError("This connection needs a base URL starting with https://");
  const body: Record<string, unknown> = {
    model: c.model,
    messages: [{ role: "system", content: r.system }, { role: "user", content: r.user }],
    ...(official ? { max_completion_tokens: max } : { max_tokens: max }),
    ...(r.json ? { response_format: { type: "json_object" } } : {}),
  };
  let j;
  try {
    j = await post(`${base}/chat/completions`, { Authorization: `Bearer ${c.apiKey}` }, body, timeout, fetchImpl);
  } catch (e) {
    // Some compatible services don't support response_format: retry once without it.
    if (e instanceof AiError && e.status === 400 && r.json && !official) {
      delete body.response_format;
      j = await post(`${base}/chat/completions`, { Authorization: `Bearer ${c.apiKey}` }, body, timeout, fetchImpl);
    } else throw e;
  }
  const choice = j.choices?.[0];
  if (choice?.finish_reason === "length") throw new AiError("The answer was cut off (too long). Try a shorter request.");
  const content = choice?.message?.content;
  return typeof content === "string" ? content : Array.isArray(content) ? content.map((p: { text?: string }) => p.text ?? "").join("") : "";
}

/** Pull the first JSON object out of a model's answer (tolerates ```json fences and stray prose). */
export function extractJson<T = unknown>(text: string): T {
  const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(text);
  const src = fenced ? fenced[1] : text;
  const start = src.indexOf("{");
  if (start < 0) throw new AiError("The AI answer did not contain JSON.");
  let depth = 0, inStr = false, esc = false;
  for (let i = start; i < src.length; i++) {
    const ch = src[i];
    if (inStr) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') inStr = false; continue; }
    if (ch === '"') inStr = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) {
      try { return JSON.parse(src.slice(start, i + 1)) as T; } catch { throw new AiError("The AI answer was not valid JSON."); }
    }
  }
  throw new AiError("The AI answer was incomplete.");
}
