import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { heuristicClassifyReply, personalizeEmail, renderTemplate, roboticReason } from "@/server/internal/ai";
import { decryptSecret, encryptSecret } from "@/server/internal/crypto";
import { parseCsvLeads } from "@/server/internal/discover";
import {
  extractEmailsFromHtml,
  extractSiteSnippet,
  isDisposableDomain,
  normalizeDomain,
  researchCompany,
} from "@/server/internal/enrich";
import { extractBouncedEmail, extractPlainText, isBounceMessage, stripQuoted } from "@/server/internal/inbox-sync";
import { effectiveDailyCap } from "@/server/internal/mailboxes";
import { inSendWindow, isSendDay, replySubject, withFooter } from "@/server/internal/scheduler";

beforeEach(() => {
  process.env.MAILBOX_ENC_KEY = randomBytes(32).toString("hex");
});

describe("internal crypto", () => {
  it("encrypts and decrypts App Passwords with AES-256-GCM", () => {
    const enc = encryptSecret("abcd efgh ijkl mnop");
    expect(enc).not.toContain("abcd");
    expect(decryptSecret(enc)).toBe("abcd efgh ijkl mnop");
  });

  it("rejects tampered ciphertext", () => {
    const enc = encryptSecret("secret-pass");
    const [iv, tag] = enc.split(":");
    const tampered = `${iv}:${tag}:${Buffer.from("wrong").toString("base64")}`;
    expect(() => decryptSecret(tampered)).toThrow();
  });
});

describe("mailbox warmup ramp", () => {
  const dayMs = 24 * 60 * 60 * 1000;
  it("ramps 5 -> 12 -> dailyCap over 2 weeks", () => {
    const start = new Date("2026-12-01T00:00:00Z");
    expect(effectiveDailyCap(25, start, new Date(start.getTime() + 1 * dayMs))).toBe(5);
    expect(effectiveDailyCap(25, start, new Date(start.getTime() + 7 * dayMs))).toBe(12);
    expect(effectiveDailyCap(25, start, new Date(start.getTime() + 14 * dayMs))).toBe(25);
    expect(effectiveDailyCap(10, start, new Date(start.getTime() + 20 * dayMs))).toBe(10);
  });
});

describe("ai template and reply heuristics", () => {
  it("renders template variables safely", () => {
    expect(renderTemplate("Hi {{first_name}} at {{company}}", { first_name: "Alex", company: "Peak" })).toBe(
      "Hi Alex at Peak",
    );
  });

  it("classifies unsubscribe, ooo, not_interested, and hot replies", () => {
    expect(heuristicClassifyReply("Re: Hi", "Please unsubscribe me").tag).toBe("unsubscribe");
    expect(heuristicClassifyReply("Out of Office", "I am away from desk").tag).toBe("ooo");
    expect(heuristicClassifyReply("Re: Hi", "Not interested, thanks").tag).toBe("not_interested");
    expect(heuristicClassifyReply("Re: Hi", "Interested, let's hop on a call Tuesday").tag).toBe("hot");
  });
});

describe("only the lead's own words", () => {
  const html = (...lines: string[]) => `Content-Type: text/html; charset=utf-8\r\n\r\n${lines.join("\r\n")}`;
  const ownWords = (raw: string) => stripQuoted(extractPlainText(raw, true));
  const optOut = "Reply unsubscribe to opt out";

  it("drops the blockquote of an HTML reply but stores it", () => {
    const raw = html("<div>Sounds great, Tuesday works</div>", `<blockquote type="cite">${optOut}</blockquote>`);
    expect(ownWords(raw)).toBe("Sounds great, Tuesday works");
    expect(extractPlainText(raw)).toContain("opt out");
  });

  it("drops everything inside nested blockquotes", () => {
    const raw = html("<div>Yes</div><blockquote>Hi<blockquote>Old</blockquote>", `${optOut}</blockquote>`);
    expect(ownWords(raw)).toBe("Yes");
  });

  it("cuts an HTML header block that has no blockquote", () => {
    const raw = html("<div>Yes please</div><div><b>From:</b> Me<br><b>Sent:</b> Monday<br>", `${optOut}</div>`);
    expect(ownWords(raw)).toBe("Yes please");
  });

  it("keeps what is typed below the quote", () => {
    const raw = html(`<blockquote>${optOut}</blockquote>`, "<p>unsubscribe me</p>");
    expect(ownWords(raw)).toBe("unsubscribe me");
  });

  it("keeps what is typed below an attribution and its quote", () => {
    const raw = html("<div>On Monday, Me wrote:</div>", `<blockquote>${optOut}</blockquote>`, "<p>unsubscribe me</p>");
    expect(ownWords(raw)).toBe("unsubscribe me");
  });

  it("does not read an address in angle brackets as a paragraph tag", () => {
    const attribution = "On Monday, Pat <pat.smith@example.test> wrote:";
    const raw = `Subject: Re\r\n\r\nYes please\r\n${attribution}\r\n${optOut}`;
    expect(extractPlainText(raw, true)).toContain("On Monday, Pat wrote:");
    expect(ownWords(raw)).toBe("Yes please");
  });

  it("matches opt-out phrases as whole words", () => {
    const tag = (body: string) => heuristicClassifyReply("Re: Hi", body).tag;
    expect(tag("Can your tool remove metadata?")).not.toBe("unsubscribe");
    for (const body of ["Please remove me", "I want to be unsubscribed", "Unsubscribe."]) {
      expect(tag(body)).toBe("unsubscribe");
    }
  });
});

describe("bounce detection and parsing", () => {
  it("detects bounces and extracts the failed recipient", () => {
    expect(isBounceMessage("mailer-daemon@googlemail.com", "Delivery Status Notification (Failure)")).toBe(true);
    expect(isBounceMessage("alex@agency.com", "Re: Quick question")).toBe(false);
    expect(
      extractBouncedEmail(
        "Your message to dead@agency.com could not be delivered from outreach1@gmail.com",
        "outreach1@gmail.com",
      ),
    ).toBe("dead@agency.com");
  });

  it("extracts plain text from raw RFC822 message", () => {
    const raw = "Subject: Hi\r\n\r\nHello world <b>test</b>";
    expect(extractPlainText(raw)).toBe("Hello world test");
  });

  it("keeps only what the lead typed in a reply", () => {
    const wrote = "On Mon, 21 Dec 2026, Me wrote:";
    const quote = "> Reply unsubscribe to opt out";
    expect(stripQuoted(`Yes please\n${wrote}\n${quote}`)).toBe("Yes please");
    expect(stripQuoted(`Yes please\nOn Mon, 21 Dec 2026 at 10:00, Me\nwrote:\n${quote}`)).toBe("Yes please");

    // Typed above, between and below quoted lines.
    expect(stripQuoted(`On second thought, unsubscribe me\n${wrote}\n${quote}`)).toBe("On second thought, unsubscribe me");
    expect(stripQuoted(`${wrote}\n> Hi\nunsubscribe me\n ${quote}\nthanks`).split(/\n+/)).toEqual([
      "unsubscribe me",
      "thanks",
    ]);

    for (const marker of [
      wrote,
      "-----Original Message-----",
      "________________________________",
      "From: Me\nSent: Monday",
      "From: Me\nDate: Monday",
    ]) {
      expect(stripQuoted(`Yes please\n${marker}\nReply unsubscribe to opt out`)).toBe("Yes please");
    }

    expect(stripQuoted("  Fine by me.\nFrom: our side, all good  ")).toBe("Fine by me.\nFrom: our side, all good");

    // A typed "<" is not a tag and must not swallow the next quote marker.
    const raw = `Subject: Re\r\n\r\nBudget < 5k works\r\n${quote}`;
    expect(stripQuoted(extractPlainText(raw))).toBe("Budget < 5k works");
  });
});

describe("enrichment and discovery helpers", () => {
  it("normalizes domains and flags disposable domains", () => {
    expect(normalizeDomain("https://www.Acme.com/contact?a=1")).toBe("acme.com");
    expect(isDisposableDomain("mailinator.com")).toBe(true);
    expect(isDisposableDomain("acme.com")).toBe(false);
  });

  it("extracts clean emails matching target domain and ignores noise", () => {
    const html = `
      <a href="mailto:hello@acme.com">Email</a>
      <img src="logo@2x.png">
      noreply@acme.com other@gmail.com team@acme.com
    `;
    expect(extractEmailsFromHtml(html, "acme.com")).toEqual(["hello@acme.com", "team@acme.com"]);
    expect(extractSiteSnippet("<script>x()</script><p>We make   shoes</p>")).toBe("We make shoes");
  });

  it("keeps only one bare address from a CSV row", () => {
    const leads = parseCsvLeads(
      [
        "email,personal_email",
        '"a@acme.test; boss@rival.test",',
        '"two@a.test; b@b.test",ok@acme.test',
        "Name <boss@rival.test>,",
        "good@acme.test,",
      ].join("\n"),
    );
    expect(leads.map((l) => l.email)).toEqual(["ok@acme.test", "good@acme.test"]);
  });

  it("parses CSV leads with BOM, quoted multi-line fields, and checks send days", () => {
    const leads = parseCsvLeads("email,first,last,company\nalex@acme.com,Alex,Lee,Acme,CEO\nbadrow");
    expect(leads).toHaveLength(1);
    expect(leads[0]).toMatchObject({ email: "alex@acme.com", firstName: "Alex", companyDomain: "acme.com" });

    const multiline = '\uFEFF"company_description","company_name","email","first_name"\n"Line 1\nLine 2","Peak","hi@peak.io","Sam"';
    const parsed = parseCsvLeads(multiline);
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({ email: "hi@peak.io", firstName: "Sam", companyName: "Peak" });

    // 2026-12-21 is a Monday (UTC)
    expect(isSendDay(["mon", "tue"], new Date("2026-12-21T10:00:00Z"))).toBe(true);
    expect(isSendDay(["wed"], new Date("2026-12-21T10:00:00Z"))).toBe(false);
  });

  it("sends only in working hours of the campaign's own time zone", () => {
    const campaign = { sendDays: ["mon"], timezone: "America/New_York", sendStartHour: 8, sendEndHour: 17 };
    // 15:00 UTC Monday is 10:00 in New York; 03:00 UTC Monday is still Sunday 22:00 there.
    expect(inSendWindow(campaign, new Date("2026-12-21T15:00:00Z"))).toBe(true);
    expect(inSendWindow(campaign, new Date("2026-12-21T03:00:00Z"))).toBe(false);
    expect(inSendWindow(campaign, new Date("2026-12-21T22:00:00Z"))).toBe(false);
    expect(inSendWindow({ ...campaign, timezone: "Not/AZone", sendStartHour: 0, sendEndHour: 24 }, new Date("2026-12-21T03:00:00Z"))).toBe(true);
  });

  it("keeps the thread subject and always adds the opt-out footer", () => {
    expect(replySubject("video ads")).toBe("Re: video ads");
    expect(replySubject("RE: video ads")).toBe("RE: video ads");
    expect(withFooter("Hi", "Acme, 1 Main St")).toBe('Hi\n\n--\nAcme, 1 Main St\nNot relevant? Reply "stop" and I won\'t email you again.');
    expect(withFooter("Hi", "")).toBe('Hi\n\n--\nNot relevant? Reply "stop" and I won\'t email you again.');
  });

  it("treats a reply of just 'stop' as an opt-out, but not the word inside a sentence", () => {
    expect(heuristicClassifyReply("Re: idea", "Stop.").tag).toBe("unsubscribe");
    expect(heuristicClassifyReply("Re: idea", "We never stop growing, send pricing").tag).not.toBe("unsubscribe");
  });
});

describe("personalizeEmail with AI on", () => {
  const input = { subjectTemplate: "Hi", bodyTemplate: "Hello {{first_name}}", instructions: "", stepNumber: 1, useAi: true };

  it("returns null instead of the template when no model answers", async () => {
    for (const key of ["GROQ_API_KEY", "OPENROUTER_API_KEY", "GEMINI_API_KEY"]) vi.stubEnv(key, "");
    expect(await personalizeEmail(input)).toBeNull();
    vi.unstubAllEnvs();
  });

  it("retries once when the first draft sounds robotic, then sends the clean one", async () => {
    vi.stubEnv("GROQ_API_KEY", "k");
    const draft = (subject: string, body: string) =>
      new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify({ subject, body }) } }] }));
    const spy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(draft("quick question for Acme", "I saw Acme and want to leverage your team."))
      .mockResolvedValueOnce(draft("acme onboarding", "Your docs say setup takes a week. We cut it to a day. Worth a look?"));
    expect(await personalizeEmail(input)).toEqual({
      subject: "acme onboarding",
      body: "Your docs say setup takes a week. We cut it to a day. Worth a look?",
    });
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockRestore();
    vi.unstubAllEnvs();
  });

  it("flags robotic phrasing and long drafts", () => {
    expect(roboticReason("hi", "I noticed your site")).toMatch(/noticed/);
    expect(roboticReason("Quick question for X", "ok")).toMatch(/Quick question/);
    expect(roboticReason("hi", "word ".repeat(120))).toMatch(/words/);
    expect(roboticReason("acme onboarding", "Setup takes a week. We cut it to a day. Worth a look?")).toBeNull();
  });

  it("never fetches a free-mail or non-public host", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    expect(await researchCompany(null, "a@gmail.com")).toBe("");
    expect(await researchCompany("127.0.0.1", "a@gmail.com")).toBe("");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
