/**
 * Structured logger with redaction. Never log passwords, full CNICs, form
 * answers, card data or secrets. Redaction is applied to keys AND values, so
 * a CNIC pasted into a free-text field is still masked.
 */
const SENSITIVE_KEYS = /pass(word)?|secret|token|authorization|cookie|cnic|card|cvv|pan|form_?data|answers|address|signature/i;
const CNIC_LIKE = /\b(\d{5})-?\d{7}-?(\d)\b/g;
const PHONE_LIKE = /(\+?92|0)3\d{2}[- ]?\d{7}\b/g;
const EMAIL_LIKE = /([A-Za-z0-9._%+-])[A-Za-z0-9._%+-]*@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g;

export function redact(value: unknown, depth = 0): unknown {
  if (depth > 6) return "[depth]";
  if (typeof value === "string") {
    return value
      .replace(CNIC_LIKE, "$1-*******-$2")
      .replace(PHONE_LIKE, "03**-*******")
      .replace(EMAIL_LIKE, "$1***@$2");
  }
  if (Array.isArray(value)) return value.map((v) => redact(v, depth + 1));
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) =>
      [k, SENSITIVE_KEYS.test(k) ? "[redacted]" : redact(v, depth + 1)]));
  }
  return value;
}

type Level = "debug" | "info" | "warn" | "error";
function log(level: Level, msg: string, ctx: Record<string, unknown> = {}) {
  const line = JSON.stringify({ level, msg, time: new Date().toISOString(), ...(redact(ctx) as object) });
  (level === "error" ? console.error : level === "warn" ? console.warn : console.log)(line);
}

export const logger = {
  debug: (m: string, c?: Record<string, unknown>) => process.env.NODE_ENV !== "production" && log("debug", m, c),
  info: (m: string, c?: Record<string, unknown>) => log("info", m, c),
  warn: (m: string, c?: Record<string, unknown>) => log("warn", m, c),
  error: (m: string, c?: Record<string, unknown>) => log("error", m, c),
};
