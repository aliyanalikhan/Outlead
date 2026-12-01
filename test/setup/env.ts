// Runs before any app module is imported.
import { inject } from "vitest";

const url = inject("databaseUrl");
process.env.DATABASE_URL = url;
process.env.DATABASE_URL_UNPOOLED = url;
// Overwritten, not defaulted: tests must never send real email.
Object.assign(process.env, {
  BETTER_AUTH_SECRET: "test-only-secret-never-used-outside-tests",
  BETTER_AUTH_URL: "http://localhost:3000",
  MAIL_SINK: "file",
  MAIL_DIR: ".mail/vitest",
  HIBP: "off",
  EMAIL_FROM: "Outlead <no-reply@outlead.designkhan.com>",
  DEMO_INBOX: "demo-inbox@example.test",
  EXPLEE_API_KEY: "test-explee-key",
  PADDLE_ENVIRONMENT: "sandbox",
  PADDLE_API_KEY: "pdl_sdbx_test_only",
  PADDLE_WEBHOOK_SECRET: "pdl_ntfset_test_only",
});
