// Plans 03 and 04 depend on these four export names and signatures.
type Recipient = { email: string; name?: string | null };

export const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

const FONT = "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;";
const FOOTER = "Outlead by Design Khan · [Postal address to be added]";

/** `heading`, `button.label` and `reason` are fixed copy or escaped here; `bodyHtml` must already be escaped. */
export function renderEmailLayout({
  heading,
  bodyHtml,
  button,
  reason,
}: {
  heading: string;
  bodyHtml: string;
  button?: { label: string; url: string };
  reason: string;
}): string {
  const cta = button
    ? `<p style="margin:24px 0 0;"><a href="${esc(button.url)}" style="display:inline-block;background:#047857;color:#FFFFFF;font-size:16px;font-weight:600;text-decoration:none;padding:12px 24px;border-radius:8px;">${esc(button.label)}</a></p>
<p style="margin:24px 0 0;font-size:14px;line-height:1.5;color:#71717A;">Button not working? Paste this link into your browser:<br><a href="${esc(button.url)}" style="color:#047857;word-break:break-all;">${esc(button.url)}</a></p>`
    : "";
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(heading)}</title></head>
<body style="margin:0;padding:0;background:#FAFAFA;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FAFAFA;${FONT}">
<tr><td align="center" style="padding:32px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#FFFFFF;border:1px solid #E4E4E7;border-radius:12px;">
<tr><td align="left" style="padding:32px;${FONT}">
<table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td width="24" height="24" align="center" style="background:#047857;border-radius:6px;color:#FFFFFF;font-size:14px;font-weight:600;">O</td>
<td style="padding-left:8px;font-size:16px;font-weight:600;color:#18181B;">Outlead</td>
</tr></table>
<h1 style="margin:32px 0 0;font-size:24px;font-weight:600;line-height:1.25;color:#18181B;">${esc(heading)}</h1>
<div style="margin-top:16px;font-size:16px;line-height:1.5;color:#3F3F46;word-break:break-word;">${bodyHtml}</div>
${cta}
</td></tr>
</table>
<p style="margin:24px 0 0;font-size:14px;line-height:1.5;color:#71717A;">${FOOTER}<br>${esc(reason)}</p>
</td></tr>
</table>
</body>
</html>`;
}

function linkMessage(
  user: Recipient,
  copy: { subject: string; heading: string; body: string; button: string; reason: string },
  url: string,
) {
  return {
    to: user.email,
    subject: copy.subject,
    html: renderEmailLayout({
      heading: copy.heading,
      bodyHtml: `<p style="margin:0;">${esc(copy.body)}</p>`,
      button: { label: copy.button, url },
      reason: copy.reason,
    }),
    text: `${copy.heading}\n\n${copy.body}\n\n${copy.button}: ${url}\n\n${FOOTER}\n${copy.reason}`,
  };
}

export function verifyEmailMessage(user: Recipient, url: string) {
  const firstName = user.name?.trim().split(/\s+/)[0] || "there";
  // Anyone can sign up with another person's address, and mail apps turn "evil.com" into a link.
  const safeName = /:\/\/|www\.|[^.\s]\.\p{L}{2,}/iu.test(firstName) ? "there" : firstName;
  return linkMessage(
    user,
    {
      subject: "Verify your email for Outlead",
      heading: "Confirm your email",
      body: `Hi ${safeName}, click the button below to verify your email and finish setting up your Outlead account. This link expires in 24 hours.`,
      button: "Verify email",
      reason:
        "You're getting this because someone signed up for Outlead with this address. If that wasn't you, ignore this email.",
    },
    url,
  );
}

export function resetEmailMessage(user: Recipient, url: string) {
  return linkMessage(
    user,
    {
      subject: "Reset your Outlead password",
      heading: "Reset your password",
      body: "We got a request to reset the password for your Outlead account. This link expires in 1 hour. If you didn't ask for this, ignore this email and your password won't change.",
      button: "Reset password",
      reason: "You're getting this because a password reset was requested for this address.",
    },
    url,
  );
}

const CREDIT_COPY: Record<number, { subject: string; heading: string; body: string }> = {
  1: {
    subject: "Your Outlead credit is running low",
    heading: "Credit running low",
    body: "Your credit is getting low. Top up to keep searching and sending without interruption.",
  },
  2: {
    subject: "Your daily sending budget was lowered",
    heading: "Your daily sending budget was lowered",
    body: "Your credit no longer covers your chosen daily budget, so we lowered it. It returns to your chosen amount after a top-up.",
  },
  3: {
    subject: "Your sending has stopped",
    heading: "Your sending has stopped",
    body: "Your credit no longer covers a daily budget, so sending has stopped. It resumes after a top-up.",
  },
};

export function creditMessage(user: Recipient, level: number, url: string) {
  const copy = CREDIT_COPY[level] ?? CREDIT_COPY[1];
  return linkMessage(
    user,
    {
      ...copy,
      button: "Top up",
      reason: "You're getting this because it's about the credit on your Outlead account.",
    },
    url,
  );
}
