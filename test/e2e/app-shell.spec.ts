import type { Page } from "@playwright/test";
import { expect, signUpAndVerify, test, uniqueEmail } from "./helpers";

const SECTIONS = ["Leads", "Campaigns", "Inbox", "Analytics", "Billing", "Settings"];
const BANNER = "Subscribe to unlock Outlead";

const userButton = (page: Page, name: string) => page.getByRole("button", { name: new RegExp(name) });

async function shot(page: Page, name: string) {
  if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/${name}.png` });
}

test("a new user lands on the locked Leads page", async ({ page }) => {
  await signUpAndVerify(page);
  await page.waitForURL((url) => url.pathname === "/app/leads");
  await expect(page.getByRole("heading", { level: 1, name: "Leads" })).toBeVisible();
  await expect(page.getByText(BANNER)).toBeVisible();
  await expect(page.getByText("Find your next customers")).toBeVisible();
});

test("every section is reachable, with logout available", async ({ page }) => {
  const account = await signUpAndVerify(page, { name: "Shell Person" });
  for (const label of SECTIONS) {
    const path = `/app/${label.toLowerCase()}`;
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: label })).toBeVisible();
    await expect(page.getByText(BANNER)).toHaveCount(label === "Billing" ? 0 : 1);
    await expect(page.locator('nav[aria-label="App"] a[aria-current="page"]')).toHaveAttribute("href", path);
    await expect(page.getByLabel("Locked")).toHaveCount(4);
    await expect(userButton(page, account.name)).toBeVisible();
    await shot(page, `app-${label.toLowerCase()}`);
  }
  await page.goto("/app/campaigns");
  await page.getByRole("link", { name: "Subscribe to unlock" }).click();
  await page.waitForURL((url) => url.pathname === "/app/billing");
  await expect(page.getByText("No active subscription")).toBeVisible();
  await expect(page.getByRole("link", { name: "Book a demo" })).toHaveAttribute("href", "/#demo");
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

test("the phone layout uses a navigation sheet", async ({ page }) => {
  await signUpAndVerify(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/app/leads");
  await shot(page, "app-phone");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Settings" }).click();
  await page.waitForURL((url) => url.pathname === "/app/settings");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});

test("long names and emails are truncated in the sidebar", async ({ page }) => {
  const email = uniqueEmail("a-very-long-address-for-the-sidebar-truncation");
  const name = "Maximiliana Alexandrovna Featherstonehaugh-Worthington";
  await signUpAndVerify(page, { name, email });
  const button = userButton(page, "Maximiliana");
  expect(await button.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true);
  await button.click();
  await expect(page.getByRole("menu").getByText(email)).toBeVisible();
});
