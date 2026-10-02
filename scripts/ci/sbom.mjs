#!/usr/bin/env node
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const out = process.argv[2] || resolve(root, ".ci-artifacts/sbom.cdx.json");
mkdirSync(dirname(out), { recursive: true });

const lock = readFileSync(resolve(root, "pnpm-lock.yaml"), "utf8");
const pkgs = new Set();
for (const line of lock.split("\n")) {
  const m = line.match(/^ {2}([@A-Za-z0-9/_.-]+)@/);
  if (m) pkgs.add(m[1]);
}
const doc = {
  bomFormat: "CycloneDX",
  specVersion: "1.5",
  version: 1,
  metadata: {
    timestamp: new Date().toISOString(),
    component: { name: "quepii", version: "0.1.0", type: "application" },
    tools: [{ name: "quepii-sbom.mjs", version: "1" }],
  },
  components: [...pkgs].sort().slice(0, 5000).map((name) => ({
    type: "library",
    name,
    "bom-ref": name,
  })),
};
writeFileSync(out, JSON.stringify(doc, null, 2));
const text = JSON.stringify(doc);
if (/BEGIN PRIVATE KEY|password=|SECRET_ACCESS/.test(text)) {
  console.error("SBOM_FAIL: sensitive pattern in SBOM");
  process.exit(1);
}
console.log(`SBOM_OK ${out} components=${doc.components.length}`);
