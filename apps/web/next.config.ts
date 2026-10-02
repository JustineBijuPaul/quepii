import type { NextConfig } from "next";

const isProd = process.env.NODE_ENV === "production";
const apiOrigin = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";
let apiHost = "http://localhost:3001";
let wsHost = "ws://localhost:3001";
try {
  const u = new URL(apiOrigin);
  apiHost = u.origin;
  wsHost = u.origin.replace(/^http/, "ws");
} catch {
  /* keep defaults */
}

/**
 * Web security headers (Module 21).
 * CSP avoids unsafe-eval in production. style-src keeps unsafe-inline for Next/Font.
 * connect-src pins API origin in production (no open https:/wss: wildcard).
 */
const csp = [
  "default-src 'self'",
  isProd
    ? "script-src 'self' 'unsafe-inline'"
    : "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  isProd
    ? `connect-src 'self' ${apiHost} ${wsHost}`
    : `connect-src 'self' ${apiHost} ${wsHost} http://localhost:3001 ws://localhost:3001`,
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "worker-src 'self' blob:",
  ...(isProd ? ["upgrade-insecure-requests"] : []),
].join("; ");

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "standalone",
  transpilePackages: [
    "@quepii/ui",
    "@quepii/tokens",
    "@quepii/api-client",
    "@quepii/crypto",
    "@quepii/types",
    "@quepii/shared",
  ],
  // Bundle analysis: install @next/bundle-analyzer when needed, then wrap this config.
  // Prefer scripts/perf/client-budgets.mjs for CI-safe size budgets (Module 89).
  headers: async () => [
    {
      source: "/(.*)",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "no-referrer" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
        { key: "Cross-Origin-Resource-Policy", value: "same-site" },
        {
          key: "Permissions-Policy",
          value: "camera=(self), microphone=(self), geolocation=(), interest-cohort=()",
        },
        { key: "Content-Security-Policy", value: csp },
        ...(isProd
          ? [
              {
                key: "Strict-Transport-Security",
                value: "max-age=63072000; includeSubDomains; preload",
              },
            ]
          : []),
        {
          key: "Cache-Control",
          value: "no-store, no-cache, must-revalidate, private",
        },
      ],
    },
  ],
};

export default nextConfig;
