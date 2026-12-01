import type { Page } from "@playwright/test";
import { expect, latestMail, mailsFor, signUpAndVerify, test, uniqueEmail } from "./helpers";

const INBOX = "demo-inbox@example.test";

async function fillDemo(page: Page, email: string) {
  const form = page.locator("#demo form");
  await form.getByLabel("Name", { exact: true }).fill("Jane Smith");
  await form.getByLabel("Work email").fill(email);
  await form.getByLabel("Company", { exact: true }).fill("Acme");
  await form.getByLabel("Website").fill("acme.com");
}

const sentFor = async (email: string) => (await mailsFor(INBOX)).filter((m) => m.replyTo === email);

test("the landing page has every section in order", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Turn your website into booked meetings");
  const order = await page.locator("main section").evaluateAll((els) => els.map((el) => el.id));
  expect(order).toEqual(["", "how", "features", "demo", "faq", "stories"]);
  await expect(page.locator("#how ol > li")).toHaveCount(3);
  await expect(page.locator("#features ul > li")).toHaveCount(4);
  await expect(page.locator("#faq [data-slot='accordion-trigger']")).toHaveCount(5);
  await page.getByRole("button", { name: "How do credits work?" }).click();
  await expect(page.getByText("Credits are non-refundable once purchased.")).toBeVisible();
  await expect(page.getByText("Coming soon", { exact: true })).toBeVisible();
  await expect(page.locator("#stories").getByText("Logo", { exact: true })).toHaveCount(5);
  expect(await page.locator("body").innerText()).not.toMatch(/\$\s?\d/);
});

test("the footer reaches the legal pages", async ({ page }) => {
  await page.goto("/");
  const footer = page.locator("footer");
  for (const path of ["/terms", "/privacy", "/acceptable-use"]) {
    await expect(footer.locator(`a[href="${path}"]`)).toBeVisible();
  }
  await footer.getByRole("link", { name: "Terms of Service" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Terms of Service" })).toBeVisible();
  await expect(footer).toBeVisible();
});

test("the header follows the sign-in state", async ({ page }) => {
  await page.goto("/");
  const header = page.locator("header");
  await expect(header.getByRole("link", { name: "Log in" })).toBeVisible();
  await header.getByRole("link", { name: "Book a demo" }).click();
  await expect(page.locator("#demo")).toBeInViewport();
  await signUpAndVerify(page);
  await page.goto("/");
  await expect(header.getByRole("link", { name: "Open app" })).toBeVisible();
});

test("the page fits a phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  for (const question of await page.locator("#faq [data-slot='accordion-trigger']").all()) {
    await question.click();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  }
  const lines = await page.locator("h1").evaluate((el) => Math.round(el.clientHeight / 44));
  expect(lines).toBeLessThanOrEqual(4);
  expect((await page.locator("header").boundingBox())!.height).toBe(64);
  if (process.env.SHOTS_DIR) {
    await page.reload();
    await page.screenshot({ path: `${process.env.SHOTS_DIR}/landing-phone.png`, fullPage: true });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.screenshot({ path: `${process.env.SHOTS_DIR}/landing-desktop.png`, fullPage: true });
    await page.setViewportSize({ width: 375, height: 812 });
  }
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByRole("dialog").getByRole("link", { name: "Sign up" })).toBeVisible();
});

test("an empty demo form is explained", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Send demo request" }).click();
  await expect(page.getByText("Please enter your name.")).toBeVisible();
  await expect(page.getByText("Please enter your website.")).toBeVisible();
});

test("a valid demo request sends exactly one email", async ({ page }) => {
  const email = uniqueEmail("demo");
  await page.goto("/");
  await fillDemo(page, email);
  await page.getByRole("button", { name: "Send demo request" }).click();
  await expect(page.getByText("Thanks, we got your request")).toBeVisible();
  await latestMail(INBOX);
  await expect.poll(async () => (await sentFor(email)).length).toBe(1);
});

test("a bot filling the hidden field sends nothing", async ({ page }) => {
  const email = uniqueEmail("bot");
  await page.goto("/");
  await fillDemo(page, email);
  await page.locator('input[name="nickname"]').fill("bot", { force: true });
  await page.getByRole("button", { name: "Send demo request" }).click();
  await expect(page.getByText("Thanks, we got your request")).toBeVisible();
  await page.waitForTimeout(3_000);
  expect(await sentFor(email)).toHaveLength(0);
});
