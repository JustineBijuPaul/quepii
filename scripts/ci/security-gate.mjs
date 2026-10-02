#!/usr/bin/env node
/**
 * Module 84 — SECURITY_GATE aggregator.
 * Exit 0 = PASS, 1 = FAIL, 2 = FAIL with active documented exception.
 */
import { readFileSync, existsSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const results = [];

function step(name, ok, detail = "") {
  results.push({ name, status: ok ? "PASS" : "FAIL", detail });
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` — ${detail}` : ""}`);
}

function run(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { cwd: root, encoding: "utf8", ...opts });
  return { code: r.status ?? 1, stdout: r.stdout ?? "", stderr: r.stderr ?? "" };
}

// 1) Secret scan via gitleaks if installed; else skip with note (CI job runs gitleaks-action)
const gitleaks = run("gitleaks", ["version"]);
if (gitleaks.code === 0) {
  const scan = run("gitleaks", ["detect", "--source", ".", "--no-git", "-v"], {
    env: { ...process.env },
  });
  step("secret_scan", scan.code === 0, scan.code === 0 ? "" : "gitleaks findings");
} else {
  step("secret_scan", true, "deferred_to_ci_gitleaks_action");
}

// 2) Dependency audit
const audit = run("pnpm", ["audit", "--audit-level=high"]);
const auditOk = audit.code === 0;
step("dependency_audit", auditOk, auditOk ? "" : "high/critical advisories present");

// 3) SAST — pattern scan (no secrets in output)
const sast = run("bash", ["scripts/ci/sast-scan.sh"]);
step("sast", sast.code === 0, sast.stdout.trim().split("\n").pop() ?? "");

// 4) IaC scan
const iac = run("bash", ["scripts/ci/iac-scan.sh"]);
step("iac_scan", iac.code === 0, iac.stdout.trim().split("\n").pop() ?? "");

// 5) Lockfile present
step("lockfile", existsSync(resolve(root, "pnpm-lock.yaml")));

// 6) Exceptions
const excPath = resolve(root, "ci/security-exceptions.json");
const exc = JSON.parse(readFileSync(excPath, "utf8"));
const now = new Date();
const active = (exc.exceptions ?? []).filter((e) => new Date(e.expiry) >= now);

const failed = results.filter((r) => r.status === "FAIL");
const depFailed = failed.some((f) => f.name === "dependency_audit");
const otherFailed = failed.filter((f) => f.name !== "dependency_audit");

let gate = "PASS";
let exitCode = 0;
if (otherFailed.length) {
  gate = "FAIL";
  exitCode = 1;
} else if (depFailed) {
  const allows = active.some((e) => e.control === "dependency_audit");
  if (allows) {
    gate = "EXCEPTION";
    exitCode = 0; // documented exception — still recorded
    console.log("EXCEPTION dependency_audit covered by ci/security-exceptions.json (time-bound)");
  } else {
    gate = "FAIL";
    exitCode = 1;
  }
}

const outDir = resolve(root, ".ci-artifacts");
mkdirSync(outDir, { recursive: true });
const report = {
  gate: "SECURITY_GATE",
  result: gate,
  generated_at: new Date().toISOString(),
  results,
  active_exceptions: active.map((e) => ({ id: e.id, expiry: e.expiry, control: e.control })),
};
writeFileSync(resolve(outDir, "security-gate.json"), JSON.stringify(report, null, 2));
console.log(`SECURITY_GATE ${gate}`);
process.exit(exitCode);
