import "server-only";

/**
 * Fixed-window rate limiter. Uses Upstash Redis REST when configured (works
 * across serverless instances); otherwise an in-memory map suitable only for
 * local development.
 */
const memory = new Map<string, { count: number; resetAt: number }>();

export async function rateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && token) {
    const k = `rl:${key}:${Math.floor(Date.now() / 1000 / windowSeconds)}`;
    const res = await fetch(`${url}/pipeline`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify([["INCR", k], ["EXPIRE", k, String(windowSeconds)]]),
      cache: "no-store",
    });
    if (!res.ok) return true;   // fail open on limiter outage; auth still applies
    const [[, count]] = (await res.json()) as [[unknown, number]];
    return count <= limit;
  }
  const now = Date.now();
  const e = memory.get(key);
  if (!e || e.resetAt < now) { memory.set(key, { count: 1, resetAt: now + windowSeconds * 1000 }); return true; }
  e.count++;
  return e.count <= limit;
}
