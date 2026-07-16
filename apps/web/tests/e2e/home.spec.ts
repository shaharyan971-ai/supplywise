import { test, expect } from "@playwright/test";

test.describe("Home page", () => {
  test("displays SupplyWise title", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: /SupplyWise/i })).toBeVisible();
  });

  test("has link to sign in", async ({ page }) => {
    await page.goto("/");
    const signInLink = page.getByRole("link", { name: /sign in/i });
    await expect(signInLink).toBeVisible();
  });
});
