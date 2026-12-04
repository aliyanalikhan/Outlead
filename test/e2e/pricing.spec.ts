import type { Page } from "@playwright/test";
import { PACKS, TOPUP_ENABLED } from "../../src/content/pricing";
import { expect, queryDb, signUpAndVerify, test } from "./helpers";

// Stands in for Paddle's script and records what the page asks of it.
const FAKE_PADDLE = `
  window.calls = { checkout: [], init: [] };
  window.PaddleBillingV1 = {
    Environment: { set: (e) => window.calls.init.push(e) },
    Initialize: (o) => window.calls.init.push(o.token),
    Checkout: { open: (o) => window.calls.checkout.push(o) },
  };
`;

async function open(page: Page, path: string) {
  await page.route("https://cdn.paddle.com/**", (route) =>
    route.fulfill({ contentType: "text/javascript", body: FAKE_PADDLE }),
  );
  await page.goto(path);
}

type Calls = { checkout: object[]; init: string[] };
const calls = (page: Page) => page.evaluate(() => (window as unknown as { calls: Calls }).calls);

for (const path of ["/app/billing", "/pricing"]) {
  test(`${path}: the slider picks the amount that checkout charges`, async ({ page, baseURL }) => {
    test.skip(!TOPUP_ENABLED, "online top-up is switched off");
    const account = await signUpAndVerify(page);
    const [{ id: accountId }] = await queryDb<{ id: string }>(
      `select a.id from accounts a join "user" u on u.id = a.owner_user_id where u.email = $1`,
      [account.email],
    );
    await open(page, path);
    await expect(page.getByRole("button", { name: "Top up $100" })).toBeEnabled();
    await page.getByRole("slider", { name: "Top-up amount" }).press("ArrowRight");
    await expect(page.getByRole("button", { name: "Top up $300" })).toBeVisible();
    await page.getByRole("button", { name: "$3,000", exact: true }).click();
    await page.getByRole("button", { name: "Top up $3,000" }).click();

    const { checkout, init } = await calls(page);
    expect(init).toEqual(["sandbox", "test_e2e_fake_token"]);
    expect(checkout).toEqual([
      {
        items: [{ priceId: PACKS[5].priceId, quantity: 1 }],
        customData: { accountId },
        customer: { email: account.email },
        settings: { displayMode: "overlay", variant: "one-page", successUrl: `${baseURL}/welcome` },
      },
    ]);
    await expect(page.locator("main")).not.toContainText(/per email|each email|\d emails/i);
  });
}

test("a signed-out visitor is sent to sign up before topping up", async ({ page }) => {
  await open(page, "/pricing");
  await expect(page.getByRole("link", { name: "Create an account to top up" })).toHaveAttribute(
    "href",
    "/signup",
  );
});

test("the welcome page loads", async ({ page }) => {
  await page.goto("/welcome");
  await expect(page.getByRole("heading", { name: "Thanks for your order" })).toBeVisible();
});
