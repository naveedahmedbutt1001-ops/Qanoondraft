import type { NextRequest } from "next/server";

/**
 * Absolute URL on this site for redirects. Behind a hosting proxy (Hostinger)
 * the request's own URL is the internal address (e.g. http://0.0.0.0:3000),
 * so use the configured public address, then the proxy's forwarded host.
 */
export function siteUrl(path: string, req?: NextRequest): URL {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "");
  if (configured) return new URL(path, configured + "/");
  const host = req?.headers.get("x-forwarded-host") ?? req?.headers.get("host");
  const proto = req?.headers.get("x-forwarded-proto") ?? "https";
  if (host && !host.startsWith("0.0.0.0")) return new URL(path, `${proto}://${host}/`);
  return new URL(path, req?.url ?? "http://localhost:3000/");
}
