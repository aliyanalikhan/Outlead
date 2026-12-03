import type { Page } from "@playwright/test";
import { safeNextPath } from "../../src/components/auth/auth-helpers";
import {
  expect,
  extractLink,
  latestMail,
  mailsFor,
  queryDb,
  signUpAndVerify,
  strongPassword,
  test,
  uniqueEmail,
} from "./helpers";

const TERMS_ERROR = "Please accept the terms to create your account.";
const VERIFY = { subjectIncludes: "Verify your email" };
const RESET = { subjectIncludes: "Reset your Outlead password" };

async function fillSignup(page: Page, email: string, name = "Auth Person") {
  await page.goto("/signup");
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Company name").fill("Auth Co");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(strongPassword());
}

async function signUp(page: Page, email: string, name?: string) {
  await fillSignup(page, email, name);
  await page.getByRole("checkbox").click();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL((url) => url.pathname === "/verify-email");
}

async function logIn(page: Page, email: string, password: string, path = "/login") {
  await page.goto(path);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Log in" }).click();
}

const inApp = (page: Page) => page.waitForURL((url) => url.pathname.startsWith("/app"));
const users = (email: string) => queryDb(`select 1 from "user" where email = $1`, [email]);

test("an unticked terms box blocks sign-up", async ({ page }) => {
  const email = uniqueEmail("terms-box");
  await fillSignup(page, email);
  await expect(page.getByRole("checkbox")).not.toBeChecked();
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText(TERMS_ERROR)).toBeVisible();
  await expect(page.getByRole("checkbox")).toBeFocused();
  await page.waitForTimeout(3_000);
  expect(new URL(page.url()).pathname).toBe("/signup");
  expect(await mailsFor(email)).toHaveLength(0);
  expect(await users(email)).toHaveLength(0);
});

test("missing and short fields are explained", async ({ page, request, baseURL }) => {
  await page.goto("/signup");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Please enter your full name.")).toBeVisible();
  await expect(page.getByText("Please enter your company name.")).toBeVisible();
  await expect(page.getByLabel("Full name")).toHaveAttribute("aria-invalid", "true");
  await expect(page.getByLabel("Full name")).toBeFocused();

  await page.getByLabel("Full name").fill("Kept Value");
  await page.getByLabel("Password", { exact: true }).fill("short12");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Use at least 8 characters.")).toBeVisible();
  await expect(page.getByLabel("Full name")).toHaveValue("Kept Value");

  const response = await request.post("/api/auth/sign-up/email", {
    headers: { origin: baseURL! },
    data: {
      name: "Short",
      company: "Short Co",
      email: uniqueEmail("short"),
      password: "short12",
      termsVersion: "2026-11-30",
    },
  });
  expect(response.status()).toBeGreaterThanOrEqual(400);
  expect(response.status()).toBeLessThan(500);
});

test("a duplicate sign-up looks like a new one", async ({ page }) => {
  const email = uniqueEmail("duplicate");
  for (let i = 0; i < 2; i++) {
    await signUp(page, email);
    await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();
    await expect(page.getByText("already exists")).toHaveCount(0);
  }
  expect(await users(email)).toHaveLength(1);
});

test("resend sends another mail and counts down", async ({ page }) => {
  const email = uniqueEmail("resend");
  await signUp(page, email);
  await latestMail(email, VERIFY);
  await page.getByRole("button", { name: "Resend email" }).click();
  await expect(page.getByText("Verification email sent.")).toBeVisible();
  await expect(page.getByRole("button", { name: /Resend in \d+s/ })).toBeDisabled();
  await expect.poll(async () => (await mailsFor(email, VERIFY)).length).toBe(2);
});

test("verifying shows the welcome toast in the app", async ({ page }) => {
  await signUpAndVerify(page);
  await expect(page.getByText("Email verified. Welcome to Outlead.")).toBeVisible();
  expect(new URL(page.url()).pathname).toMatch(/^\/app/);
});

test("bad verification links show the expired state", async ({ page }) => {
  for (const path of [
    "/verify-email/result?error=INVALID_TOKEN",
    "/api/auth/verify-email?token=garbage&callbackURL=/verify-email/result",
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: "This link has expired" })).toBeVisible();
    await expect(page.getByRole("link", { name: "Request a new link" })).toHaveAttribute("href", "/login");
  }
});

test("log in follows only same-site next paths", async ({ page, context, baseURL }) => {
  const account = await signUpAndVerify(page);
  await context.clearCookies();

  await logIn(page, account.email, strongPassword());
  await expect(page.getByText("Incorrect email or password.")).toBeVisible();

  await logIn(page, account.email, account.password);
  await inApp(page);

  await context.clearCookies();
  await logIn(page, account.email, account.password, "/login?next=/app/settings");
  await page.waitForURL((url) => url.pathname === "/app/settings");

  await context.clearCookies();
  await logIn(page, account.email, account.password, "/login?next=//evil.example");
  await inApp(page);
  expect(new URL(page.url()).host).toBe(new URL(baseURL!).host);
});

test("the next-path guard rejects off-site values", () => {
  for (const bad of [undefined, "https://evil.example", "//evil.example", "/\\evil.example", "/\t/evil.example", "/.//evil.example", "app"]) {
    expect(safeNextPath(bad)).toBe("/app");
  }
  expect(safeNextPath("/app/settings?tab=1")).toBe("/app/settings?tab=1");
});

test("an unverified login re-sends the link", async ({ page }) => {
  const email = uniqueEmail("unverified");
  await fillSignup(page, email);
  const password = await page.getByLabel("Password", { exact: true }).inputValue();
  await page.getByRole("checkbox").click();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL((url) => url.pathname === "/verify-email");
  await latestMail(email, VERIFY);

  await logIn(page, email, password);
  await page.waitForURL((url) => url.pathname === "/verify-email");
  expect(new URL(page.url()).searchParams.get("email")).toBe(email);
  await expect.poll(async () => (await mailsFor(email, VERIFY)).length).toBe(2);

  // The re-sent link works the same way as the first one.
  await page.goto(extractLink((await mailsFor(email, VERIFY))[0]));
  await inApp(page);
});

test("signed-in users skip sign-up and log-in", async ({ page }) => {
  await signUpAndVerify(page);
  for (const path of ["/login", "/signup"]) {
    await page.goto(path);
    expect(new URL(page.url()).pathname).toMatch(/^\/app/);
  }
});

test("password reset replaces the password and ends other sessions", async ({
  page,
  context,
  browser,
  baseURL,
}) => {
  test.setTimeout(90_000); // sign-up, a reset and four log-ins against a remote database
  const account = await signUpAndVerify(page);
  await context.clearCookies();

  const other = await browser.newContext({
    baseURL,
    extraHTTPHeaders: { "x-forwarded-for": "10.250.0.1" },
  });
  const otherPage = await other.newPage();
  await logIn(otherPage, account.email, account.password);
  await inApp(otherPage);

  const requestReset = async (email: string) => {
    await page.goto("/forgot-password");
    await page.getByLabel("Email").fill(email);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByText("If an account exists for")).toBeVisible();
  };
  await requestReset(uniqueEmail("nobody"));
  await requestReset(account.email);

  await page.goto(extractLink(await latestMail(account.email, RESET)));
  await expect(page.getByRole("heading", { name: "Choose a new password" })).toBeVisible();
  const newPassword = strongPassword();
  await page.getByLabel("New password").fill(newPassword);
  await page.getByLabel("Confirm password").fill(`${newPassword}x`);
  await page.getByRole("button", { name: "Update password" }).click();
  await expect(page.getByText("Passwords don't match.")).toBeVisible();
  await page.getByLabel("Confirm password").fill(newPassword);
  await page.getByRole("button", { name: "Update password" }).click();
  await page.waitForURL((url) => url.pathname === "/login");
  await expect(page.getByText("Password updated. Log in with your new password.")).toBeVisible();

  await logIn(page, account.email, account.password);
  await expect(page.getByText("Incorrect email or password.")).toBeVisible();
  await logIn(page, account.email, newPassword);
  await inApp(page);

  await otherPage.goto("/app");
  await otherPage.waitForURL((url) => url.pathname === "/login");
  await expect(otherPage.getByText("Your session has ended. Please log in again.")).toBeVisible();
  await other.close();
});

test("a bad reset link shows the expired state", async ({ page }) => {
  await page.goto("/reset-password?error=INVALID_TOKEN");
  await expect(page.getByRole("heading", { name: "This reset link has expired" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Request a new link" })).toHaveAttribute(
    "href",
    "/forgot-password",
  );
});

test("the 11th sign-in attempt from one address is refused", async ({ page, request, baseURL }) => {
  const ip = "10.251.0.1";
  const statuses: number[] = [];
  for (let i = 0; i < 11; i++) {
    const response = await request.post("/api/auth/sign-in/email", {
      headers: { origin: baseURL!, "x-forwarded-for": ip },
      data: { email: "nobody@example.test", password: "wrong-password" },
    });
    statuses.push(response.status());
  }
  expect(statuses.slice(0, 10)).not.toContain(429);
  expect(statuses[10]).toBe(429);

  await page.setExtraHTTPHeaders({ "x-forwarded-for": ip });
  await logIn(page, "nobody@example.test", "wrong-password");
  await expect(
    page.getByText("Too many failed attempts. Please wait a few minutes and try again."),
  ).toBeVisible();
});

test("the session cookie is host-only and httpOnly", async ({ page, context }) => {
  await signUpAndVerify(page);
  const cookie = (await context.cookies()).find((c) => c.name.includes("session_token"));
  expect(cookie?.httpOnly).toBe(true);
  expect(cookie?.domain).toBe("localhost");
});

test("emails escape user values", async ({ page }) => {
  const email = uniqueEmail("escape");
  await signUp(page, email, "<b>Eve</b> Example");
  const mail = await latestMail(email, VERIFY);
  expect(mail.html).toContain("&lt;b&gt;Eve&lt;/b&gt;");
  expect(mail.html).not.toContain("<b>Eve</b>");
  expect(mail.html).toContain("Outlead by Design Khan");
  expect(mail.html).toContain("Confirm your email");
});

test("auth screens fit a 375px phone", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  const long = "a.very.long.address.for.testing.wrapping.1234567890@example-company.com";
  const screens = [
    "/signup",
    "/login",
    `/verify-email?email=${encodeURIComponent(long)}`,
    "/forgot-password",
    "/reset-password?error=INVALID_TOKEN",
  ];
  for (const [i, path] of screens.entries()) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, path).toBeLessThanOrEqual(0);
    if (process.env.SHOTS_DIR) {
      await page.screenshot({ path: `${process.env.SHOTS_DIR}/auth-${i}.png`, fullPage: true });
    }
  }
});
