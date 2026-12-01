import { POLICY_VERSION } from "../../src/content/legal/version";
import {
  expect,
  extractLink,
  latestMail,
  queryDb,
  strongPassword,
  test,
  uniqueEmail,
} from "./helpers";

test("sign up, verify the email, land in /app and stay signed in", async ({ page }) => {
  const email = uniqueEmail("tracer");
  const name = "Tracer Person";

  await page.goto("/signup");
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Company name").fill("Tracer Ltd");
  await page.getByLabel("Work email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(strongPassword());

  // An unticked box blocks the request.
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Please accept the terms to create your account.")).toBeVisible();
  expect(await queryDb(`select 1 from "user" where email = $1`, [email])).toHaveLength(0);

  await page.getByRole("checkbox").click();
  await page.getByRole("button", { name: "Create account" }).click();
  await page.waitForURL((url) => url.pathname === "/verify-email");
  expect(new URL(page.url()).searchParams.get("email")).toBe(email);

  const mail = await latestMail(email, { subjectIncludes: "Verify your email for Outlead" });
  expect(mail.subject).toBe("Verify your email for Outlead");

  await page.goto(extractLink(mail));
  await page.waitForURL((url) => url.pathname.startsWith("/app"));
  await expect(page.getByText(name)).toBeVisible();

  await page.reload();
  expect(new URL(page.url()).pathname).toMatch(/^\/app/);
  await expect(page.getByText(name)).toBeVisible();

  const [user] = await queryDb(
    `select email_verified, terms_version, terms_accepted_at from "user" where email = $1`,
    [email],
  );
  expect(user.email_verified).toBe(true);
  expect(user.terms_version).toBe(POLICY_VERSION);
  expect(user.terms_accepted_at).not.toBeNull();
});

test("a visitor without a session is sent from /app to login", async ({ page }) => {
  await page.goto("/app");
  const url = new URL(page.url());
  expect(url.pathname + url.search).toBe("/login?next=%2Fapp");
});

test("the server rejects sign-up without the current policy version", async ({ request, baseURL }) => {
  for (const termsVersion of [undefined, "1999-01-01"]) {
    const email = uniqueEmail("terms");
    const response = await request.post("/api/auth/sign-up/email", {
      headers: { origin: baseURL! },
      data: {
        name: "No Terms",
        company: "No Terms Ltd",
        email,
        password: strongPassword(),
        termsVersion,
      },
    });
    expect(response.status()).toBeGreaterThanOrEqual(400);
    expect(response.status()).toBeLessThan(500);
    expect(await queryDb(`select 1 from "user" where email = $1`, [email])).toHaveLength(0);
  }
});
