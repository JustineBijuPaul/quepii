import { test, expect } from "@playwright/test";

test("login page renders without leaking secrets", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { name: /log in|sign in|quepii/i })).toBeVisible({
    timeout: 15_000,
  });
  const content = await page.content();
  expect(content).not.toMatch(/BEGIN PRIVATE KEY/);
  expect(content).not.toMatch(/JWT_ACCESS_SECRET/);
});
