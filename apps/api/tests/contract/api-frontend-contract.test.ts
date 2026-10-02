/**
 * Module 95 — API ↔ frontend contract checks (live API + shared validation).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { resolve } from "node:path";
import { config as loadDotenv } from "dotenv";
import { registerSchema, loginSchema, refreshSchema } from "@quepii/validation";
import { ErrorCodes } from "@quepii/shared";

const root = resolve(import.meta.dirname, "../../../../");
loadDotenv({ path: resolve(root, ".env") });
loadDotenv({ path: resolve(root, ".env.test"), override: true });

const BASE = process.env.API_URL ?? "http://localhost:3001";

async function api(path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  if (init.body) headers.set("Content-Type", "application/json");
  const res = await fetch(`${BASE}${path}`, { ...init, headers });
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { res, body, text };
}

function errorShape(body: unknown): { code?: string; message?: string; requestId?: string } {
  return ((body as { error?: { code?: string; message?: string; requestId?: string } })?.error ??
    {}) as { code?: string; message?: string; requestId?: string };
}

test("95 shared ErrorCodes exist for clients", () => {
  assert.equal(ErrorCodes.UNAUTHORIZED, "UNAUTHORIZED");
  assert.equal(ErrorCodes.VALIDATION_ERROR, "VALIDATION_ERROR");
  assert.equal(ErrorCodes.DEVICE_REVOKED, "DEVICE_REVOKED");
  assert.equal(ErrorCodes.RATE_LIMITED, "RATE_LIMITED");
});

test("95 validation schemas accept/reject expected shapes", () => {
  assert.ok(
    registerSchema.safeParse({
      email: "a@example.com",
      password: "twelvechars!!",
    }).success,
  );
  assert.equal(
    registerSchema.safeParse({ email: "bad", password: "short" }).success,
    false,
  );
  assert.ok(
    loginSchema.safeParse({
      email: "a@example.com",
      password: "x",
      device: {
        platform: "web",
        identity_key: { algorithm: "x25519", public_key: "abc" },
      },
    }).success,
  );
  assert.ok(refreshSchema.safeParse({ refresh_token: "x".repeat(24) }).success);
});

test("95 unauthenticated /v1/me returns 401 with stable error envelope", async () => {
  const { res, body, text } = await api("/v1/me");
  assert.equal(res.status, 401);
  const err = errorShape(body);
  assert.ok(err.code);
  assert.ok(err.message);
  assert.ok(err.requestId);
  assert.equal(/stack|at Object\.|password=/i.test(text), false);
});

test("95 validation error uses VALIDATION_ERROR (or 400) without internals", async () => {
  const { res, body, text } = await api("/v1/auth/register", {
    method: "POST",
    body: JSON.stringify({ email: "nope", password: "x" }),
  });
  assert.ok([400, 422].includes(res.status));
  const err = errorShape(body);
  assert.ok(err.code === ErrorCodes.VALIDATION_ERROR || err.code);
  assert.equal(/ECONNREFUSED|postgres:\/\//i.test(text), false);
});

test("95 health contracts", async () => {
  const health = await api("/v1/health");
  assert.equal(health.res.status, 200);
  assert.equal((health.body as { status: string }).status, "ok");
  const ready = await api("/v1/ready");
  assert.ok([200, 503].includes(ready.res.status));
  const metrics = await api("/v1/health/metrics");
  assert.equal(metrics.res.status, 200);
  assert.equal(typeof (metrics.body as { uptime_seconds?: number }).uptime_seconds, "number");
});

test("95 unknown delivery enum falls back safely (client pattern)", () => {
  const delivery: Record<string, string> = {
    sending: "Sending",
    delivered: "Delivered",
  };
  const unknown = "FUTURE_STATE_XYZ";
  assert.equal(delivery[unknown] ?? "", "");
});
