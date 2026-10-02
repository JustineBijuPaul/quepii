import { defineConfig } from "@playwright/test";

/**
 * Module 86 — optional web smoke. Prefer API E2E in CI.
 * Do not record traces with chat plaintext.
 */
export default defineConfig({
  testDir: "./tests",
  timeout: 60_000,
  retries: 0,
  use: {
    baseURL: process.env.WEB_URL ?? "http://localhost:3000",
    screenshot: "off",
    video: "off",
    trace: "off",
  },
  reporter: [["list"]],
});
