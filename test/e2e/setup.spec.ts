import { expect, signUpAndVerify, test } from "./helpers";

const OLD = ["company", "targeting", "schedule", "auto-replies", "email"];

test("an unfunded user sees the locked Setup page, also from the old addresses", async ({ page }) => {
  test.setTimeout(90_000); // several page loads against a remote database
  await signUpAndVerify(page);
  for (const path of ["/app/setup", ...OLD.map((name) => `/app/setup/${name}`)]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: "Setup" })).toBeVisible();
    await expect(page.getByText("Add credits to unlock Outlead")).toHaveCount(1);
    await expect(page.locator('nav[aria-label="App"] a[aria-current="page"]')).toHaveAttribute("href", "/app/setup");
  }
});
