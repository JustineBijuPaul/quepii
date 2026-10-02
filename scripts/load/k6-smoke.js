/**
 * Module 87 — k6 smoke load (health/ready). Synthetic only.
 * Run: k6 run scripts/load/k6-smoke.js
 * Or: docker run --rm -i grafana/k6 run - < scripts/load/k6-smoke.js
 */
import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  scenarios: {
    baseline: {
      executor: "constant-vus",
      vus: Number(__ENV.VUS || 5),
      duration: __ENV.DURATION || "30s",
    },
  },
  thresholds: {
    http_req_failed: ["rate<0.05"],
    http_req_duration: ["p(95)<2000"],
  },
};

const BASE = __ENV.API_URL || "http://host.docker.internal:3001";

export default function () {
  const health = http.get(`${BASE}/v1/health`);
  check(health, { "health 200": (r) => r.status === 200 });
  const ready = http.get(`${BASE}/v1/ready`);
  check(ready, { "ready 200": (r) => r.status === 200 });
  // Ensure response bodies never treated as message content
  check(health, { "no private key leak": (r) => !String(r.body).includes("PRIVATE KEY") });
  sleep(0.2);
}
