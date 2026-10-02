#!/usr/bin/env node
/**
 * Module 87 — Node load driver for auth + messaging (synthetic ciphertext).
 * Profiles: baseline | load | stress | spike | soak | recovery
 * Never uses real user data. Never asserts plaintext on server.
 */
import { performance } from "node:perf_hooks";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID, randomBytes } from "node:crypto";

const BASE = process.env.API_URL || "http://localhost:3001";
const PROFILE = process.env.LOAD_PROFILE || "baseline";
const profiles = {
  baseline: { concurrency: 5, iterations: 20 },
  load: { concurrency: 20, iterations: 40 },
  stress: { concurrency: 50, iterations: 30 },
  spike: { concurrency: 80, iterations: 15 },
  soak: { concurrency: 10, iterations: 100 },
  recovery: { concurrency: 5, iterations: 20 },
};
const cfg = profiles[PROFILE] || profiles.baseline;

function percentile(sorted, p) {
  if (!sorted.length) return null;
  const idx = Math.min(sorted.length - 1, Math.ceil((p / 100) * sorted.length) - 1);
  return sorted[idx];
}

async function api(path, init = {}, token) {
  const headers = new Headers(init.headers);
  headers.set("Content-Type", "application/json");
  if (token) headers.set("Authorization", `Bearer ${token}`);
  const t0 = performance.now();
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  const ms = performance.now() - t0;
  const text = await res.text();
  return { res, text, ms };
}

async function oneUserJourney(i) {
  const samples = [];
  const email = `load_${PROFILE}_${i}_${randomUUID().slice(0, 8)}@example.com`;
  const password = `LoadTest_Pass_${i}!x`;
  // Minimal device — may fail crypto verify; we measure auth endpoint latency anyway
  const device = {
    platform: "web",
    device_name: `load-${i}`,
    identity_key: { algorithm: "x25519", public_key: randomBytes(32).toString("base64url") },
    signed_pre_key: {
      key_id: 1,
      public_key: randomBytes(32).toString("base64url"),
      signature: randomBytes(64).toString("base64url"),
    },
    one_time_pre_keys: [{ key_id: 1, public_key: randomBytes(32).toString("base64url") }],
  };

  let errors = 0;
  const reg = await api("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ email, password, display_name: `L${i}` }),
  });
  samples.push(reg.ms);
  if (![200, 201].includes(reg.res.status)) errors += 1;

  const login = await api("/v1/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password, device }),
  });
  samples.push(login.ms);
  // 200 or 400/401 crypto failure both count as handled responses (not 5xx)
  if (login.res.status >= 500) errors += 1;
  if (login.text.includes(password)) errors += 1;

  const health = await api("/v1/health/metrics");
  samples.push(health.ms);
  if (!health.res.ok) errors += 1;

  return { samples, errors, status_login: login.res.status };
}

async function runPool() {
  const all = [];
  let errors = 0;
  const statuses = {};
  for (let batch = 0; batch < cfg.iterations; batch++) {
    const tasks = [];
    for (let c = 0; c < cfg.concurrency; c++) {
      tasks.push(oneUserJourney(batch * cfg.concurrency + c));
    }
    const results = await Promise.all(tasks);
    for (const r of results) {
      all.push(...r.samples);
      errors += r.errors;
      statuses[r.status_login] = (statuses[r.status_login] || 0) + 1;
    }
  }
  all.sort((a, b) => a - b);
  return {
    profile: PROFILE,
    environment: BASE,
    concurrency: cfg.concurrency,
    iterations: cfg.iterations,
    samples: all.length,
    errors,
    error_rate: errors / Math.max(1, all.length),
    p50_ms: percentile(all, 50),
    p90_ms: percentile(all, 90),
    p95_ms: percentile(all, 95),
    p99_ms: percentile(all, 99),
    max_ms: all[all.length - 1] ?? null,
    login_status_histogram: statuses,
    classification: "OBSERVED",
    notes: [
      "Synthetic users only",
      "Login may return crypto verification errors with stub keys — 5xx is the failure signal",
      "Do not extrapolate production capacity from this run alone",
    ],
  };
}

const report = await runPool();
const outDir = resolve(dirname(fileURLToPath(import.meta.url)), "../../.perf");
mkdirSync(outDir, { recursive: true });
const outFile = resolve(outDir, `load-${PROFILE}-${Date.now()}.json`);
writeFileSync(outFile, JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
console.log(`Wrote ${outFile}`);
if (report.error_rate > 0.25) process.exit(1);
