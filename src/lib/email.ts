// No "server-only" here (auth.ts imports this); never import it from client code.
import { mkdir, rename, writeFile } from "node:fs/promises";
import path from "node:path";
import { Resend } from "resend";

type Message = { to: string; subject: string; html: string; text: string; replyTo?: string };

let client: Resend | undefined;

// Never log bodies, links or tokens here.
export async function sendEmail(message: Message): Promise<void> {
  if (process.env.MAIL_SINK === "file" && process.env.VERCEL_ENV !== "production") {
    const dir = process.env.MAIL_DIR || ".mail";
    await mkdir(dir, { recursive: true });
    const name = `${Date.now()}-${crypto.randomUUID()}.json`;
    const body = JSON.stringify({ ...message, sentAt: new Date().toISOString() });
    // Write then rename so readers never see a half-written file.
    const tmp = path.join(dir, `${name}.tmp`);
    await writeFile(tmp, body);
    await rename(tmp, path.join(dir, name));
    return;
  }
  const { RESEND_API_KEY, EMAIL_FROM } = process.env;
  if (!RESEND_API_KEY || !EMAIL_FROM) {
    throw new Error("Email is not configured: set RESEND_API_KEY and EMAIL_FROM");
  }
  client ??= new Resend(RESEND_API_KEY);
  // Resend returns errors instead of throwing.
  const { error } = await client.emails.send({ from: EMAIL_FROM, ...message });
  if (error) throw new Error(`Email send failed: ${error.name}`);
}
