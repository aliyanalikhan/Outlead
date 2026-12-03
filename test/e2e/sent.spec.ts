import { expect, signUpAndVerify, test } from "./helpers";

test("an unfunded user sees the sample Sent page", async ({ page }) => {
  await signUpAndVerify(page);
  await page.goto("/app/sent");
  await expect(page.getByText("Sample data.")).toBeVisible();
  await expect(page.getByRole("link", { name: "Buy credits" })).toHaveAttribute("href", "/app/billing");
});
