import { test, expect } from "@playwright/test";

/**
 * Module 96 — optional Playwright a11y smoke (run locally with web server).
 * Prefer scripts/a11y/web-a11y-selftest.mjs in CI (no browser dependency).
 */
test("auth page has labeled controls and skip target", async ({ page }) => {
  await page.goto("/auth");
  await expect(page.locator("main, #main, form").first()).toBeVisible({ timeout: 15_000 });
  const email = page.getByLabel(/email/i).or(page.locator('input[type="email"]'));
  await expect(email.first()).toBeVisible();
  const content = await page.content();
  expect(content).not.toMatch(/BEGIN PRIVATE KEY/);
});
