// Plans 03 and 04 depend on these four export names and signatures.
type Recipient = { email: string; name?: string | null };

export const esc = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

/** `heading`, `button.label` and `reason` are fixed copy; `bodyHtml` must already be escaped. */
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
  const cta = button ? `<p><a href="${esc(button.url)}">${esc(button.label)}</a></p>` : "";
  return `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><title>${esc(heading)}</title></head>
<body>
<h1>${esc(heading)}</h1>
${bodyHtml}
${cta}
<p><small>${esc(reason)}</small></p>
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
      bodyHtml: `<p>${esc(copy.body)}</p>`,
      button: { label: copy.button, url },
      reason: copy.reason,
    }),
    text: `${copy.heading}\n\n${copy.body}\n\n${copy.button}: ${url}\n\n${copy.reason}`,
  };
}

export function verifyEmailMessage(user: Recipient, url: string) {
  const firstName = user.name?.trim().split(/\s+/)[0] || "there";
  // A name containing a URL must not become the first link in the email.
  const safeName = /:\/\/|www\./i.test(firstName) ? "there" : firstName;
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
