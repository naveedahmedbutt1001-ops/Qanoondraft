import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Application-level encryption for stored form answers (CNICs, addresses,
 * legal facts). Database backups and anyone with SQL access see only
 * ciphertext. Format: "v1.<keyId>.<iv>.<tag>.<ciphertext>" (base64url parts).
 *
 * keyId lets keys rotate: new writes use FORM_DATA_KEY, reads fall back to
 * FORM_DATA_KEY_PREVIOUS.
 */
const ALG = "aes-256-gcm";

type Keyring = { current: Buffer; previous?: Buffer };

export function keyring(currentB64: string, previousB64?: string): Keyring {
  const current = Buffer.from(currentB64, "base64");
  if (current.length !== 32) throw new Error("FORM_DATA_KEY must be 32 bytes");
  const previous = previousB64 ? Buffer.from(previousB64, "base64") : undefined;
  return { current, previous: previous?.length === 32 ? previous : undefined };
}

const keyId = (k: Buffer) => k.subarray(0, 4).toString("hex");   // non-secret fingerprint is fine: it identifies, does not reveal

export function encryptJson(value: unknown, ring: Keyring, aad = ""): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv(ALG, ring.current, iv);
  if (aad) cipher.setAAD(Buffer.from(aad));
  const ct = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", keyId(ring.current), iv.toString("base64url"), tag.toString("base64url"), ct.toString("base64url")].join(".");
}

export function decryptJson<T = unknown>(payload: string, ring: Keyring, aad = ""): T {
  const [v, kid, iv, tag, ct] = payload.split(".");
  if (v !== "v1") throw new Error("Unknown ciphertext version");
  const key = [ring.current, ring.previous].find((k) => k && keyId(k) === kid);
  if (!key) throw new Error("No key available for this ciphertext");
  const d = createDecipheriv(ALG, key, Buffer.from(iv, "base64url"));
  if (aad) d.setAAD(Buffer.from(aad));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return JSON.parse(Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8")) as T;
}
