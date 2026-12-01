// Not a "use server" file: nothing here is a public endpoint.
import "server-only";
import { z } from "zod";
import { sendEmail } from "@/lib/email";
import { esc, renderEmailLayout } from "@/lib/email-templates";
import { hit } from "./rate-limit";

const FIELDS = ["name", "email", "company", "website", "message"] as const;
type FieldName = (typeof FIELDS)[number];

export type DemoState = {
  ok: boolean;
  email?: string;
  fieldErrors?: Partial<Record<FieldName, string>>;
  formError?: string;
  values?: Record<FieldName, string>;
};

const INVALID_EMAIL = "Enter a valid email address, like jane@company.com.";
const INVALID_WEBSITE = "Enter a website, like company.com.";

const required = (what: string) =>
  z.string().trim().min(1, `Please enter your ${what}.`).max(200, `Keep your ${what} under 200 characters.`);

function toUrl(value: string) {
  const url = URL.parse(/^https?:\/\//i.test(value) ? value : `https://${value}`);
  return url && /[^.]\.[^.]/.test(url.hostname) ? url.href : null;
}

const schema = z.object({
  name: required("name"),
  email: required("work email").pipe(z.email(INVALID_EMAIL)),
  company: required("company"),
  website: required("website").transform((value, ctx) => {
    const url = toUrl(value);
    if (url) return url;
    ctx.addIssue({ code: "custom", message: INVALID_WEBSITE });
    return z.NEVER;
  }),
  message: z.string().trim().max(2000, "Keep your message under 2,000 characters."),
});

export function renderDemoRequestEmail(input: z.infer<typeof schema>, submittedAt: Date) {
  const rows: [string, string][] = [
    ["Name", input.name],
    ["Email", input.email],
    ["Company", input.company],
    ["Website", input.website],
    ["Message", input.message || "—"],
    ["Submitted", submittedAt.toISOString()],
  ];
  const replyLine = `Reply to this email to answer ${input.name} directly.`;
  const reason = "Sent by the Outlead website demo form.";
  // Line breaks are added only after escaping.
  const cell = (value: string) => esc(value).replace(/\n/g, "<br>");
  const table = rows
    .map(
      ([label, value]) =>
        `<tr><td style="padding:4px 16px 4px 0;vertical-align:top;font-size:14px;font-weight:600;color:#71717A;">${esc(label)}</td><td style="padding:4px 0;vertical-align:top;font-size:16px;word-break:break-word;">${cell(value)}</td></tr>`,
    )
    .join("");
  return {
    subject: `New demo request: ${input.company}`.replace(/[\r\n]+/g, " "),
    html: renderEmailLayout({
      heading: "New demo request",
      bodyHtml: `<table role="presentation" cellpadding="0" cellspacing="0">${table}</table><p>${esc(replyLine)}</p>`,
      reason,
    }),
    text: `New demo request\n\n${rows.map(([l, v]) => `${l}: ${v}`).join("\n")}\n\n${replyLine}\n\n${reason}`,
  };
}

export async function processDemoRequest(formData: FormData, ip: string): Promise<DemoState> {
  // Browsers submit textarea line breaks as CRLF, which would count twice against the limit.
  const text = (key: string) => String(formData.get(key) ?? "").replace(/\r\n?/g, "\n");
  const values = Object.fromEntries(FIELDS.map((f) => [f, text(f)])) as Record<FieldName, string>;

  const parsed = schema.safeParse(values);
  if (!parsed.success) {
    const fieldErrors: DemoState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) {
      fieldErrors[issue.path[0] as FieldName] ??= issue.message;
    }
    return { ok: false, fieldErrors, values };
  }
  const input = parsed.data;
  // Honeypot: bots see success, nothing is sent.
  if (text("nickname")) return { ok: true, email: input.email };

  try {
    const allowed =
      (await hit(`demo:ip:${ip}`, 5, 600)) && (await hit("demo:all", 100, 86_400));
    if (!allowed) {
      return {
        ok: false,
        values,
        formError: "Too many requests from this device. Please wait a few minutes and try again.",
      };
    }
    const to = process.env.DEMO_INBOX;
    if (!to) throw new Error("DEMO_INBOX is not set");
    // The visitor's address is only ever Reply-To, never the sender.
    await sendEmail({ to, replyTo: input.email, ...renderDemoRequestEmail(input, new Date()) });
    return { ok: true, email: input.email };
  } catch (error) {
    console.error("Demo request failed:", error instanceof Error ? error.message : error);
    return {
      ok: false,
      values,
      formError: "We couldn't send your request. Please try again, or email us at business@designkhan.com.",
    };
  }
}
