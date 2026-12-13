/**
 * AI layer: request shapes per provider (fake fetch), JSON extraction,
 * template normalisation + lint + one repair round, document drafts.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { complete, extractJson, type AiConnection } from "../src/lib/ai/client";
import { generateDocumentDraft, generateTemplateDraft, normalizeDocument, normalizeTemplate } from "../src/lib/ai/templates";
import { LIBRARY, asDefinition } from "../src/lib/templates/library";
import { assemble, validateForm } from "../src/lib/engine";
import { sampleData } from "../src/lib/engine/sample-data";

type Call = { url: string; headers: Record<string, string>; body: any };
function fakeFetch(reply: (c: Call, n: number) => { status?: number; json: unknown }) {
  const calls: Call[] = [];
  const f = (async (url: string, init: RequestInit) => {
    const c = { url, headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) };
    calls.push(c);
    const r = reply(c, calls.length);
    return new Response(JSON.stringify(r.json), { status: r.status ?? 200 });
  }) as unknown as typeof fetch;
  return { f, calls };
}
const req = { system: "S", user: "U", json: true, maxTokens: 100 };

test("each provider gets the right request and its answer is read", async () => {
  const oa = fakeFetch(() => ({ json: { choices: [{ message: { content: '{"ok":true}' }, finish_reason: "stop" }] } }));
  assert.equal(await complete({ kind: "openai", model: "gpt-6.2-sol", apiKey: "sk-xxx" }, req, oa.f), '{"ok":true}');
  assert.equal(oa.calls[0].url, "https://api.openai.com/v1/chat/completions");
  assert.equal(oa.calls[0].headers.Authorization, "Bearer sk-xxx");
  assert.equal(oa.calls[0].body.max_completion_tokens, 100);
  assert.deepEqual(oa.calls[0].body.response_format, { type: "json_object" });
  assert.equal(oa.calls[0].body.temperature, undefined, "no sampling parameters");

  const an = fakeFetch(() => ({ json: { content: [{ type: "text", text: "hi" }], stop_reason: "end_turn" } }));
  assert.equal(await complete({ kind: "anthropic", model: "claude-sonnet-5-5", apiKey: "ak" }, req, an.f), "hi");
  assert.equal(an.calls[0].url, "https://api.anthropic.com/v1/messages");
  assert.equal(an.calls[0].headers["x-api-key"], "ak");
  assert.equal(an.calls[0].headers["anthropic-version"], "2023-06-01");
  assert.equal(an.calls[0].body.system, "S");

  const ge = fakeFetch(() => ({ json: { candidates: [{ content: { parts: [{ text: "g" }] }, finishReason: "STOP" }] } }));
  assert.equal(await complete({ kind: "gemini", model: "gemini-3.8-flash", apiKey: "gk" }, req, ge.f), "g");
  assert.match(ge.calls[0].url, /models\/gemini-3\.8-flash:generateContent$/);
  assert.equal(ge.calls[0].headers["x-goog-api-key"], "gk");
  assert.equal(ge.calls[0].body.generationConfig.responseMimeType, "application/json");

  // OpenAI-compatible: retried without response_format when the service rejects it
  const co = fakeFetch((c, n) => (n === 1 ? { status: 400, json: { error: { message: "response_format not supported" } } } : { json: { choices: [{ message: { content: "c" } }] } }));
  assert.equal(await complete({ kind: "openai_compatible", model: "deepseek-chat", apiKey: "dk", baseUrl: "https://api.deepseek.com/v1/" }, req, co.f), "c");
  assert.equal(co.calls[0].url, "https://api.deepseek.com/v1/chat/completions");
  assert.equal(co.calls[1].body.response_format, undefined);
  assert.equal(co.calls[1].body.max_tokens, 100);

  const bad = fakeFetch(() => ({ status: 401, json: { error: { message: "Invalid API key" } } }));
  await assert.rejects(complete({ kind: "openai", model: "m", apiKey: "x" }, req, bad.f), /401: Invalid API key/);
  const cut = fakeFetch(() => ({ json: { choices: [{ message: { content: "{" }, finish_reason: "length" }] } }));
  await assert.rejects(complete({ kind: "openai", model: "m", apiKey: "x" }, req, cut.f), /cut off/);
});

test("extractJson copes with fences and prose", () => {
  assert.deepEqual(extractJson('Here you go:\n```json\n{"a": "x}y", "b": {"c": 1}}\n```'), { a: "x}y", b: { c: 1 } });
  assert.throws(() => extractJson("no json here"), /did not contain JSON/);
});

// A "perfect" AI answer: a real library template written the way the prompt asks.
const lib = asDefinition(LIBRARY.find((l) => l.docSlug === "general-power-of-attorney")!);
const goodAnswer = JSON.stringify({ sections: lib.sections, fields: lib.fields, clauses: lib.clauses, formalities: lib.formalities, legalBasis: "Powers of Attorney Act 1882 — VERIFY" });

test("template drafts: normalised, linted, assemble in both languages", async () => {
  const ai = fakeFetch(() => ({ json: { content: [{ type: "text", text: goodAnswer }] } }));
  const conn: AiConnection = { kind: "anthropic", model: "m", apiKey: "k" };
  const r = await generateTemplateDraft(conn, { documentName: "General Power of Attorney", jurisdiction: "federal", instructions: "A general power of attorney" }, ai.f);
  assert.equal(ai.calls.length, 1, "no repair needed");
  assert.deepEqual(r.problems, []);
  assert.deepEqual(r.draft.languages, ["en", "ur"]);
  const tpl = { ...lib, ...r.draft };
  const v = validateForm(tpl, sampleData(tpl));
  assert.ok(v.ok);
  assert.ok(assemble(tpl, v.clean, "ur").blocks.length > 5);
});

test("template drafts with problems get one repair round", async () => {
  const broken = JSON.stringify({ sections: [{ key: "Parties!", title: "Parties" }], fields: [{ key: "Name", section: "parties", type: "weird", label: "Name" }],
    clauses: [{ key: "t", kind: "title", body: { en: "DEED" } }, { key: "p", kind: "preamble", body: { en: "I, {{name}}, and {{missing_field}}." } }] });
  const ai = fakeFetch((_c, n) => ({ json: { choices: [{ message: { content: n === 1 ? broken : goodAnswer } }] } }));
  const r = await generateTemplateDraft({ kind: "openai", model: "m", apiKey: "k" }, { documentName: "GPA", jurisdiction: "punjab", instructions: "x".repeat(30) }, ai.f);
  assert.equal(ai.calls.length, 2, "asked once more with the problems listed");
  assert.match(ai.calls[1].body.messages[1].content, /missing_field/);
  assert.deepEqual(r.problems, []);

  const n = normalizeTemplate(JSON.parse(broken));
  assert.equal(n.sections[0].key, "parties", "keys cleaned");
  assert.equal(n.fields[0].type, "text", "unknown type replaced");
  assert.equal(n.fields[0].label.ur, "Name", "missing Urdu label falls back to English");
});

test("document drafts: blocks numbered, markdown stripped, refusals surfaced", async () => {
  const d = normalizeDocument({ title: "Sale Agreement", blocks: [
    { kind: "preamble", text: "This **agreement** is made…" }, { kind: "clause", text: "First." }, { kind: "clause", text: "Second." },
    { kind: "bogus", text: "Third." }, { kind: "signature_block", text: "Seller\nBuyer" }, { kind: "clause", text: "   " }] });
  assert.equal(d.blocks[0].kind, "title", "title added");
  assert.deepEqual(d.blocks.filter((b) => b.number).map((b) => b.number), [1, 2, 3]);
  assert.ok(!d.blocks.some((b) => b.text.includes("**")));
  assert.throws(() => normalizeDocument({ refuse: "Not a legal document." }), /declined: Not a legal document/);
  assert.throws(() => normalizeDocument({ blocks: [] }), /usable document/);

  const ai = fakeFetch(() => ({ json: { candidates: [{ content: { parts: [{ text: JSON.stringify({ title: "اقرار نامہ", blocks: [{ kind: "title", text: "اقرار نامہ" }, { kind: "preamble", text: "میں [_____]" }, { kind: "clause", text: "شق" }] }) }] } }] } }));
  const r = await generateDocumentDraft({ kind: "gemini", model: "m", apiKey: "k" }, { categoryName: "Affidavits", language: "ur", jurisdiction: "federal", title: "Affidavit", description: "x".repeat(50) }, ai.f);
  assert.equal(r.title, "اقرار نامہ");
  assert.match(ai.calls[0].body.contents[0].parts[0].text, /Language: Urdu/);
});
