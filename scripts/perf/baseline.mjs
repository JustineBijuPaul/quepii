#!/usr/bin/env node
/**
 * Quepii performance baseline against a running API.
 * Measures real latencies — never invents numbers.
 * Usage: node scripts/perf/baseline.mjs [baseUrl]
 */
import { performance } from "node:perf_hooks";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.argv[2] || process.env.API_URL || "http://localhost:3001";
const ITER = Number(process.env.PERF_ITER || 30);

function percentile(sorted, p) {
  if (!sorted.length) return null;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

async function time(fn) {
  const t0 = performance.now();
  const result = await fn();
  return { ms: performance.now() - t0, result };
}

async function sample(name, fn) {
  const samples = [];
  let errors = 0;
  for (let i = 0; i < ITER; i++) {
    try {
      const { ms, result } = await time(fn);
      if (result?.ok === false) errors += 1;
      samples.push(ms);
    } catch {
      errors += 1;
    }
  }
  samples.sort((a, b) => a - b);
  return {
    name,
    n: samples.length,
    errors,
    error_rate: errors / ITER,
    p50_ms: percentile(samples, 50),
    p95_ms: percentile(samples, 95),
    p99_ms: percentile(samples, 99),
    min_ms: samples[0] ?? null,
    max_ms: samples[samples.length - 1] ?? null,
  };
}

const health = await sample("GET /health", async () => {
  const res = await fetch(`${BASE}/health`);
  return { ok: res.ok };
});
const ready = await sample("GET /v1/ready", async () => {
  const res = await fetch(`${BASE}/v1/ready`);
  return { ok: res.ok };
});
const metrics = await sample("GET /v1/health/metrics", async () => {
  const res = await fetch(`${BASE}/v1/health/metrics`);
  return { ok: res.ok };
});

const report = {
  generated_at: new Date().toISOString(),
  base_url: BASE,
  iterations: ITER,
  journeys: [health, ready, metrics],
  notes: [
    "Authenticated journey benchmarks require seeded credentials; run scripts/perf/auth-journey.mjs when available.",
    "WebSocket scalability (1k–10k) requires dedicated load environment — not measured here.",
  ],
};

const outDir = resolve(dirname(fileURLToPath(import.meta.url)), "../../.perf");
mkdirSync(outDir, { recursive: true });
const outFile = resolve(outDir, `baseline-${Date.now()}.json`);
writeFileSync(outFile, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
console.log(`Wrote ${outFile}`);
