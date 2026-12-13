import type { NextConfig } from "next";

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      // `npm run dev` needs 'unsafe-eval' (React Refresh / webpack dev runtime); production builds do not.
      `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : ""}`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob:",
      "font-src 'self' data:",
      `connect-src 'self' ${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}${process.env.NODE_ENV === "development" ? " ws: wss:" : ""}`,
      "frame-ancestors 'none'",
      "form-action 'self' https://getsafepay.com https://*.getsafepay.com https://whop.com https://*.whop.com",
    ].join("; "),
  },
];

const config: NextConfig = {
  poweredByHeader: false,
  // Lint runs separately (npm run lint); a lint warning should never block a deploy.
  eslint: { ignoreDuringBuilds: true },
  // Docker builds (Hostinger VPS) set NEXT_OUTPUT=standalone for a small self-contained server.
  // Hostinger's managed Node.js hosting runs `next start`, which needs the normal output.
  ...(process.env.NEXT_OUTPUT === "standalone" ? { output: "standalone" as const } : {}),
  // Word templates uploaded in Admin → Upload a template can be up to 5 MB.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  // Document rendering libraries run only on the server.
  serverExternalPackages: ["docx", "playwright-core"],
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      // Review links carry a secret token in the URL: never leak it via Referer, never index.
      { source: "/lawyer-review/:path*", headers: [{ key: "Referrer-Policy", value: "no-referrer" }, { key: "X-Robots-Tag", value: "noindex, nofollow" }] },
      // Sandboxed preview iframes have an opaque origin; fonts are public (OFL).
      { source: "/fonts/:file*", headers: [{ key: "Access-Control-Allow-Origin", value: "*" }, { key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    ];
  },
};

export default config;
