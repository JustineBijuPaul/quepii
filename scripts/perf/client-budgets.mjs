#!/usr/bin/env node
/**
 * Module 88/89 — client performance budgets (static checks).
 * Does not invent runtime Core Web Vitals — records budgets + optional .next size.
 */
import { existsSync, readdirSync, statSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const budgets = {
  web_first_js_kb: { soft: 450, hard: 900, note: "First-load JS after Next build (soft/hard)" },
  web_chat_render_window: { value: 120, note: "Max message nodes mounted in chat DOM" },
  mobile_flatlist: {
    initialNumToRender: 16,
    windowSize: 7,
    note: "FlatList windowing props in apps/mobile/app/chat.tsx",
  },
  api_ready_p95_ms: { soft: 200, hard: 500, note: "From scripts/perf/baseline.mjs when API up" },
};

function dirSizeKb(dir) {
  if (!existsSync(dir)) return null;
  let total = 0;
  const walk = (p) => {
    for (const name of readdirSync(p)) {
      const fp = join(p, name);
      const st = statSync(fp);
      if (st.isDirectory()) walk(fp);
      else total += st.size;
    }
  };
  walk(dir);
  return Math.round(total / 1024);
}

const nextStatic = resolve(root, "apps/web/.next/static");
const staticKb = dirSizeKb(nextStatic);

const report = {
  generated_at: new Date().toISOString(),
  budgets,
  observed: {
    web_next_static_kb: staticKb,
    classification: staticKb == null ? "NOT_TESTED" : "OBSERVED",
    note:
      staticKb == null
        ? "Run pnpm --filter @quepii/web build to populate .next/static size"
        : "Aggregate .next/static size — not identical to Lighthouse LCP",
  },
  privacy: "No message content, tokens, or keys are recorded",
};

const outDir = resolve(root, ".perf");
mkdirSync(outDir, { recursive: true });
const out = resolve(outDir, `client-budgets-${Date.now()}.json`);
writeFileSync(out, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
console.log(`Wrote ${out}`);

if (staticKb != null && staticKb > budgets.web_first_js_kb.hard * 4) {
  // hard * 4 because static/ includes chunks beyond first load — warn only
  console.warn("WARN: .next/static larger than expected; inspect with ANALYZE=1 build");
}
