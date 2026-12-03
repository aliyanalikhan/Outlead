import { expect, signUpAndVerify, test } from "./helpers";

const SAMPLE: Record<string, string> = {
  "/app/setup/company": "Company profile",
  "/app/setup/targeting": "Targeting",
  "/app/setup/schedule": "Sending schedule",
  "/app/setup/auto-replies": "Auto-replies",
};

test("an unfunded user sees the sample setup pages and the locked email page", async ({ page }) => {
  test.setTimeout(90_000); // five page loads against a remote database
  await signUpAndVerify(page);
  for (const [path, title] of Object.entries(SAMPLE)) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
    await expect(page.getByText("Sample data.")).toBeVisible();
  }
  await page.goto("/app/setup/email");
  await expect(page.getByRole("heading", { level: 1, name: "Email sequence" })).toBeVisible();
  await expect(page.getByText("Add credits to unlock Outlead")).toHaveCount(1);
});
