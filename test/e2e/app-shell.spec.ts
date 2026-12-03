import type { Page } from "@playwright/test";
import { expect, signUpAndVerify, test, uniqueEmail } from "./helpers";

const SECTIONS: [label: string, path: string][] = [
  ["Leads", "/app/leads"],
  ["Campaigns", "/app/campaigns"],
  ["Replies", "/app/inbox"],
  ["Setup", "/app/setup"],
  ["Analytics", "/app/analytics"],
  ["Billing", "/app/billing"],
  ["Settings", "/app/settings"],
];
const TABS = ["/app", "/app/campaigns", "/app/inbox", "/app/setup"];
const BANNER = "Add credits to unlock Outlead";
// Billing and Analytics do not carry the locked-page banner.
const NO_BANNER = ["Billing", "Analytics"];

const userButton = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(name) });

async function shot(page: Page, name: string) {
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/${name}.png` });
}

test("a new user lands on Home", async ({ page }) => {
  await signUpAndVerify(page);
  await page.waitForURL((url) => url.pathname === "/app");
  await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeVisible();
  await expect(page.getByText(BANNER)).toHaveCount(1);
  await expect(page.locator('nav[aria-label="App"] a[aria-current="page"]')).toHaveAttribute("href", "/app");
  // No credit means no project, so nothing is read from the provider.
  await expect(page.getByText("Analysing")).toHaveCount(0);
});

test("every section is reachable, with logout available", async ({ page }) => {
  test.setTimeout(90_000); // eleven page loads against a remote database
  const account = await signUpAndVerify(page, { name: "Shell Person" });
  for (const [label, path] of SECTIONS) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: label })).toBeVisible();
    await expect(page.getByText(BANNER)).toHaveCount(NO_BANNER.includes(label) ? 0 : 1);
    await expect(page.locator('nav[aria-label="App"] a[aria-current="page"]')).toHaveCount(TABS.includes(path) ? 1 : 0);
    await expect(userButton(page, account.name)).toBeVisible();
    await shot(page, `app-${label.toLowerCase()}`);
  }
  await page.goto("/app/campaigns");
  await expect(page.getByRole("link", { name: "Buy credits" })).toHaveAttribute("href", "/app/billing");
  await page.goto("/app/billing");
  await expect(page.getByText("$0.00", { exact: true })).toBeVisible();
  await expect(page.getByRole("slider", { name: "Top-up amount" })).toBeVisible();
});

test("the tabs, account menu and credit are in the top bar", async ({ page }) => {
  const account = await signUpAndVerify(page);
  await page.goto("/app/settings");
  const nav = page.locator('nav[aria-label="App"]');
  for (const [name, href] of Object.entries({ Home: "/app", Campaigns: "/app/campaigns", Replies: "/app/inbox", Setup: "/app/setup" })) {
    await expect(nav.getByRole("link", { name, exact: true })).toHaveAttribute("href", href);
  }
  await expect(page.getByText("Credit: $0.00")).toBeVisible();
  await expect(page.getByRole("link", { name: "Top up" })).toHaveAttribute("href", "/app/billing");
  await userButton(page, account.name).click();
  await expect(page.getByRole("menuitem", { name: "Sent", exact: true })).toHaveAttribute("href", "/app/sent");
});

test("settings shows the sign-up values after a reload", async ({ page }) => {
  const account = await signUpAndVerify(page, { name: "Settings Person", company: "Settings Co" });
  await page.goto("/app/settings");
  await page.reload();
  const card = page.locator("dl");
  for (const value of [account.name, account.company, account.email]) {
    await expect(card.getByText(value)).toBeVisible();
  }
});

test("an unknown section is a 404", async ({ page }) => {
  await signUpAndVerify(page);
  await page.goto("/app/unknown-section");
  await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
});

for (const from of ["/app/settings", "/app/billing"]) {
  test(`logging out from ${from} ends the session`, async ({ page }) => {
    const account = await signUpAndVerify(page, { name: "Leaving Person" });
    await page.goto(from);
    await userButton(page, account.name).click();
    await page.getByRole("menuitem", { name: "Log out" }).click();
    await page.waitForURL((url) => url.pathname === "/login");
    await expect(page.getByText("You're logged out.")).toBeVisible();
    await page.goto("/app");
    expect(new URL(page.url()).search).toBe("?next=%2Fapp");
  });
}

test("the phone layout fits and its tabs work", async ({ page }) => {
  await signUpAndVerify(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/app/leads");
  await shot(page, "app-phone");
  await page.locator('nav[aria-label="App"]').getByRole("link", { name: "Setup" }).click();
  await page.waitForURL((url) => url.pathname === "/app/setup");
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("a long name and email stay inside the account menu", async ({ page }) => {
  const email = uniqueEmail("a-very-long-address-for-the-menu-wrapping");
  const name = "Maximiliana Alexandrovna Featherstonehaugh-Worthington";
  await signUpAndVerify(page, { name, email });
  await userButton(page, "Maximiliana").click();
  await expect(page.getByRole("menu").getByText(email)).toBeVisible();
});
