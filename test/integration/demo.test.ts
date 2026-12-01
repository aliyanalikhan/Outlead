import { readdir, readFile, rm } from "node:fs/promises";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "@/db";
import { sendEmail } from "@/lib/email";
import { processDemoRequest } from "@/server/demo";
import { hit } from "@/server/rate-limit";
import { truncateAll } from "../setup/db";

vi.mock("@/lib/email", async (importActual) => {
  const actual = await importActual<typeof import("@/lib/email")>();
  return { sendEmail: vi.fn(actual.sendEmail) };
});

const dir = () => process.env.MAIL_DIR!;
const mails = async () =>
  Promise.all(
    (await readdir(dir()).catch(() => [])).map(async (n) => JSON.parse(await readFile(path.join(dir(), n), "utf8"))),
  );

beforeEach(async () => {
  await truncateAll();
  await rm(dir(), { recursive: true, force: true });
});

const VALID = {
  name: "Jane Smith",
  email: "jane@acme.test",
  company: "Acme",
  website: "acme.com",
  message: "",
};
const submit = (changes: Record<string, string> = {}, ip = "10.0.0.1") => {
  const form = new FormData();
  for (const [key, value] of Object.entries({ ...VALID, ...changes })) form.set(key, value);
  return processDemoRequest(form, ip);
};

describe("rate limit", () => {
  it("allows the maximum, then refuses until the window expires", async () => {
    const results = [];
    for (let i = 0; i < 6; i++) results.push(await hit("k", 5, 600));
    expect(results).toEqual([true, true, true, true, true, false]);
    await pool.query("update request_counters set expires_at = now() - interval '1 second'");
    expect(await hit("k", 5, 600)).toBe(true);
  });

  it("counts concurrent hits exactly", async () => {
    const results = await Promise.all(Array.from({ length: 20 }, () => hit("burst", 5, 60)));
    expect(results.filter(Boolean)).toHaveLength(5);
  });
});

describe("demo request", () => {
  it("emails the owner with Reply-To and escaped values", async () => {
    expect(await submit({ company: "<b>Acme</b>" })).toMatchObject({ ok: true, email: VALID.email });
    const [mail, ...rest] = await mails();
    expect(rest).toHaveLength(0);
    expect(mail).toMatchObject({
      to: "demo-inbox@example.test",
      replyTo: VALID.email,
      subject: "New demo request: <b>Acme</b>",
    });
    expect(mail.html).toContain("&lt;b&gt;Acme&lt;/b&gt;");
    expect(mail.html).not.toContain("<b>Acme</b>");
    expect(mail.html).toContain("—");
    expect(mail.text).toContain("Message: —");
  });

  it("keeps message line breaks and escapes them safely", async () => {
    await submit({ message: "first\r\n<i>second</i>" });
    expect((await mails())[0].html).toContain("first<br>&lt;i&gt;second&lt;/i&gt;");
  });

  it("silently drops a filled honeypot", async () => {
    expect((await submit({ nickname: "bot" })).ok).toBe(true);
    expect(await mails()).toHaveLength(0);
  });

  it("explains each invalid field and keeps the values", async () => {
    const empty = await submit({ name: "", email: "", company: " ", website: "" });
    expect(empty.fieldErrors).toEqual({
      name: "Please enter your name.",
      email: "Please enter your work email.",
      company: "Please enter your company.",
      website: "Please enter your website.",
    });
    const bad = await submit({ email: "nope", website: "not a site", message: "x".repeat(2001) });
    expect(bad.fieldErrors).toEqual({
      email: "Enter a valid email address, like jane@company.com.",
      website: "Enter a website, like company.com.",
      message: "Keep your message under 2,000 characters.",
    });
    expect(bad.values?.website).toBe("not a site");
    expect(await mails()).toHaveLength(0);
  });

  it("accepts a website with or without https", async () => {
    for (const website of ["company.com", "https://company.com"]) {
      expect((await submit({ website })).ok).toBe(true);
    }
    expect((await submit({ message: "x\r\n".repeat(1000) })).ok).toBe(true);
  });

  it("refuses the sixth request from one address", async () => {
    for (let i = 0; i < 5; i++) expect((await submit()).ok).toBe(true);
    expect((await submit()).formError).toBe(
      "Too many requests from this device. Please wait a few minutes and try again.",
    );
    expect(await mails()).toHaveLength(5);
  });

  it("keeps line breaks out of the subject", async () => {
    await submit({ company: "Acme\r\nBcc: x@evil.test" });
    expect((await mails())[0].subject).not.toMatch(/[\r\n]/);
  });

  it("reports a send failure and keeps the values", async () => {
    vi.mocked(sendEmail).mockRejectedValueOnce(new Error("down"));
    const state = await submit();
    expect(state.formError).toContain("We couldn't send your request.");
    expect(state.values?.company).toBe("Acme");
  });
});
