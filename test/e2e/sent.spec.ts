import { expect, signUpAndVerify, test } from "./helpers";

test("an unfunded user sees the locked Sent page", async ({ page }) => {
  await signUpAndVerify(page);
  await page.goto("/app/sent");
  await expect(page.getByRole("heading", { level: 1, name: "Sent" })).toBeVisible();
  await expect(page.getByText("Add credits to unlock Outlead")).toHaveCount(1);
  await expect(page.locator('nav[aria-label="App"] a[aria-current="page"]')).toHaveAttribute("href", "/app/sent");
});
