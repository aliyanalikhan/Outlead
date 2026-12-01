import { expect, test } from "./helpers";

test("an unknown route shows the branded 404 page", async ({ page }) => {
  const response = await page.goto("/this-page-does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Go to homepage" })).toHaveAttribute("href", "/");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});
