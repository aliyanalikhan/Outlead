import { defineConfig, devices } from "@playwright/test";
import { dbUrlFor } from "./scripts/test-db.mjs";

// Worker processes inherit these, so parallel worktrees never collide.
process.env.E2E_PORT ??= String(3100 + Math.floor(Math.random() * 800));
process.env.E2E_DB ??= `outlead_e2e_${Date.now()}`;

const { E2E_PORT, E2E_DB } = process.env;
const baseURL = `http://localhost:${E2E_PORT}`;
const databaseUrl = dbUrlFor(E2E_DB);

export default defineConfig({
  testDir: "test/e2e",
  globalTeardown: "./test/e2e/global-teardown.ts",
  use: { baseURL },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: {
    command: `node scripts/migrate.mjs --create && npm run build && npx next start -p ${E2E_PORT}`,
    url: baseURL,
    timeout: 240_000,
    reuseExistingServer: false,
    env: {
      // Both are set so nothing falls back to the shared dev database.
      DATABASE_URL: databaseUrl,
      DATABASE_URL_UNPOOLED: databaseUrl,
      BETTER_AUTH_SECRET: "e2e-only-secret-never-used-outside-tests",
      BETTER_AUTH_URL: baseURL,
      MAIL_SINK: "file",
      MAIL_DIR: `.mail/${E2E_DB}`,
      HIBP: "off",
      EMAIL_FROM: "Outlead <no-reply@outlead.designkhan.com>",
      DEMO_INBOX: "demo-inbox@example.test",
      WEBHOOK_TEST_SECRET: "e2e-webhook-secret",
      // Paddle.js is faked in the tests, and no spec may trigger a provider call.
      EXPLEE_API_KEY: "canary-provider-key-e2e",
      PADDLE_ENVIRONMENT: "sandbox",
      PADDLE_CLIENT_TOKEN: "test_e2e_fake_token",
    },
  },
});
