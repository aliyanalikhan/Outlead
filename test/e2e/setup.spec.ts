import { expect, signUpAndVerify, test } from "./helpers";

const PAGES: Record<string, string> = {
  "/app/setup/company": "Company profile",
  "/app/setup/targeting": "Targeting",
  "/app/setup/schedule": "Schedule",
  "/app/setup/auto-replies": "Auto-replies",
  "/app/setup/email": "Email sequence",
};

test("an unfunded user sees the locked state on all five setup pages", async ({ page }) => {
  test.setTimeout(90_000); // five page loads against a remote database
  await signUpAndVerify(page);
  const nav = page.locator('nav[aria-label="App"]');
  for (const [path, title] of Object.entries(PAGES)) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByText("Add credits to unlock Outlead")).toHaveCount(1);
    await expect(nav.locator('a[aria-current="page"]')).toHaveAttribute("href", path);
    for (const href of Object.keys(PAGES)) await expect(nav.locator(`a[href="${href}"]`)).toHaveCount(1);
  }
});
