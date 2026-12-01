import { POLICY_VERSION } from "../../src/content/legal/version";
import { expect, test } from "./helpers";

const PAGES = [
  ["/terms", "Terms of Service"],
  ["/privacy", "Privacy Policy"],
  ["/acceptable-use", "Acceptable Use Policy"],
] as const;

for (const [path, title] of PAGES) {
  test(`${path} is a public draft with the shared version`, async ({ page }) => {
    const response = await page.goto(path);
    expect(response?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveCount(1);
    await expect(page.locator("h1")).toHaveText(title);
    await expect(page.getByText(`Version ${POLICY_VERSION}`)).toBeVisible();
    await expect(page.getByText("Draft. This document will be reviewed by a lawyer")).toBeVisible();
    await expect(page.getByText("[Postal address to be added]").first()).toBeVisible();

    await page.setViewportSize({ width: 375, height: 800 });
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });
}

test("the documents say what they must", async ({ page }) => {
  await page.goto("/terms");
  await expect(
    page.getByText("Usage credits are non-refundable once purchased. You can cancel your subscription"),
  ).toBeVisible();
  await page.goto("/acceptable-use");
  for (const word of ["Spam", "gambling", "adult", "crypto", "weapons", "drugs", "phishing", "opt-out"]) {
    await expect(page.locator("article")).toContainText(word, { ignoreCase: true });
  }
});

test("the sign-up checkbox links reach the documents", async ({ page, request }) => {
  await page.goto("/signup");
  for (const [path, title] of PAGES) {
    await expect(page.locator("form").getByRole("link", { name: title })).toHaveAttribute("href", path);
    expect((await request.get(path)).status()).toBe(200);
  }
});
