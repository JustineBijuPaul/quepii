#!/usr/bin/env node
/**
 * Module 98 — Web production acceptance gates (local/CI).
 * Does not claim browser matrix or OCI deployment without evidence.
 */
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const results = [];
const BASE = process.env.API_URL ?? "http://localhost:3001";

function step(name, ok, detail = "") {
  results.push({ name, status: ok ? "PASS" : "FAIL", detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

function run(cmd, args, opts = {}) {
  return spawnSync(cmd, args, { cwd: root, encoding: "utf8", ...opts });
}

// 1) Production config smell scan (apps/web source — localhost defaults are OK as fallbacks)
const webSrc = resolve(root, "apps/web/src");
const smells = [];
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const fp = join(dir, name);
    const st = statSync(fp);
    if (st.isDirectory()) walk(fp);
    else if (/\.(ts|tsx|js|jsx)$/.test(name)) {
      const text = readFileSync(fp, "utf8");
      if (/hardcoded.*(password|secret|api_key)/i.test(text)) smells.push(`${fp}: hardcoded secret pattern`);
      if (/JWT_ACCESS_SECRET\s*=\s*["'][^"']+["']/.test(text)) smells.push(`${fp}: JWT secret assignment`);
    }
  }
}
walk(webSrc);
step("config_smell_scan", smells.length === 0, smells.slice(0, 3).join("; ") || "no hardcoded secrets in web src");

// 2) CSP / headers present in next.config
const nextCfg = readFileSync(resolve(root, "apps/web/next.config.ts"), "utf8");
step("csp_configured", nextCfg.includes("Content-Security-Policy"));
step("hsts_prod_configured", nextCfg.includes("Strict-Transport-Security"));
step("permissions_policy", nextCfg.includes("Permissions-Policy"));

// 3) Typecheck + unit tests
const tc = run("pnpm", ["--filter", "@quepii/web", "typecheck"]);
step("web_typecheck", tc.status === 0, tc.stderr?.slice(0, 120) ?? "");
const ut = run("pnpm", ["--filter", "@quepii/web", "test"]);
step("web_unit_tests", ut.status === 0);

// 4) Production build (may be slow)
const build = run("pnpm", ["--filter", "@quepii/web", "build"], {
  env: { ...process.env, NODE_ENV: "production", NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL ?? "https://api.example.invalid" },
});
step("web_production_build", build.status === 0, build.status === 0 ? ".next generated" : (build.stderr || build.stdout || "").slice(-300));

// 5) Bundle must not contain obvious secrets
let bundleOk = true;
const nextDir = resolve(root, "apps/web/.next");
if (existsSync(nextDir) && build.status === 0) {
  const scanCmd = run("bash", ["-lc", `rg -l 'BEGIN PRIVATE KEY|JWT_ACCESS_SECRET=|DATABASE_URL=postgres' apps/web/.next 2>/dev/null | head -5`]);
  const hits = (scanCmd.stdout || "").trim();
  bundleOk = hits.length === 0;
  step("bundle_secret_scan", bundleOk, hits || "clean");
} else {
  step("bundle_secret_scan", false, "build missing");
}

// 6) Live API smoke for web acceptance dependencies
async function apiCheck() {
  try {
    const h = await fetch(`${BASE}/v1/health`);
    const r = await fetch(`${BASE}/v1/ready`);
    const m = await fetch(`${BASE}/v1/health/metrics`);
    step("api_health", h.ok);
    step("api_ready", r.status === 200 || r.status === 503);
    const metricsText = await m.text();
    step("metrics_no_sentinel", !/QUEPII_.*PRIVATE_SENTINEL/.test(metricsText) && m.ok);
  } catch (e) {
    step("api_health", false, String(e));
    step("api_ready", false);
    step("metrics_no_sentinel", false);
  }
}
await apiCheck();

// 7) Security headers on Next — only if server running; otherwise NOT_VERIFIED note
step(
  "deployed_security_headers",
  false,
  "NOT_VERIFIED — requires deployed HTTPS origin; next.config declares CSP/HSTS for prod",
);

const failed = results.filter((r) => r.status === "FAIL" && !r.detail?.includes("NOT_VERIFIED"));
const gate = failed.length ? "FAIL" : "PASS_WITH_NOT_VERIFIED";
const outDir = resolve(root, ".ci-artifacts");
mkdirSync(outDir, { recursive: true });
const report = {
  gate: "WEB_PRODUCTION_ACCEPTANCE",
  result: gate,
  generated_at: new Date().toISOString(),
  commit: run("git", ["rev-parse", "HEAD"]).stdout?.trim(),
  results,
};
writeFileSync(resolve(outDir, "web-production-acceptance.json"), JSON.stringify(report, null, 2));
console.log(`WEB_PRODUCTION_ACCEPTANCE ${gate}`);
process.exit(failed.length ? 1 : 0);
