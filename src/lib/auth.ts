// No "server-only" here: `npx auth generate` loads this file.
import { waitUntil } from "@vercel/functions";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { haveIBeenPwned } from "better-auth/plugins";
import { z } from "zod";
import { POLICY_VERSION } from "@/content/legal/version";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { accounts, wallets } from "@/db/schema";
import { sendEmail } from "@/lib/email";
import { resetEmailMessage, verifyEmailMessage } from "@/lib/email-templates";

const vercelOrigin = (host: string | undefined) => (host ? `https://${host}` : undefined);

const baseURL =
  process.env.BETTER_AUTH_URL ||
  vercelOrigin(process.env.VERCEL_BRANCH_URL || process.env.VERCEL_URL) ||
  "http://localhost:3000";

const trustedOrigins = [
  baseURL,
  vercelOrigin(process.env.VERCEL_URL),
  vercelOrigin(process.env.VERCEL_BRANCH_URL),
  vercelOrigin(process.env.VERCEL_PROJECT_PRODUCTION_URL),
].filter((origin) => origin !== undefined);

// The switch exists for e2e only and can never disable the check in production.
const breachCheck = !(process.env.HIBP === "off" && process.env.VERCEL_ENV !== "production");

export const auth = betterAuth({
  appName: "Outlead",
  baseURL,
  trustedOrigins,
  database: drizzleAdapter(db, { provider: "pg", schema, transaction: true }),
  advanced: {
    database: { generateId: "uuid" },
    // Email is sent after the response, which also removes a timing side channel.
    backgroundTasks: { handler: waitUntil },
  },
  account: { modelName: "auth_account" },
  user: {
    additionalFields: {
      company: {
        type: "string",
        required: true,
        input: true,
        validator: { input: z.string().trim().min(1).max(200) },
      },
      termsVersion: {
        type: "string",
        required: true,
        input: true,
        validator: { input: z.literal(POLICY_VERSION) },
      },
      termsAcceptedAt: {
        type: "date",
        required: true,
        input: false,
        defaultValue: () => new Date(),
      },
    },
  },
  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => sendEmail(resetEmailMessage(user, url)),
  },
  emailVerification: {
    sendOnSignUp: true,
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24,
    sendVerificationEmail: async ({ user, url }) => {
      // Every link lands on the result page, including those re-sent by a login attempt.
      const link = new URL(url);
      link.searchParams.set("callbackURL", "/verify-email/result");
      await sendEmail(verifyEmailMessage(user, link.toString()));
    },
  },
  session: { expiresIn: 60 * 60 * 24 * 30, updateAge: 60 * 60 * 24 },
  rateLimit: {
    enabled: true,
    storage: "database", // memory would be per serverless instance
    customRules: {
      "/sign-in/email": { window: 15 * 60, max: 10 },
      "/sign-up/email": { window: 60 * 60, max: 10 },
      "/send-verification-email": { window: 60 * 60, max: 5 },
      "/request-password-reset": { window: 60 * 60, max: 5 },
    },
  },
  databaseHooks: {
    user: {
      create: {
        // Every user gets one tenant account and one empty wallet. Safe to repeat.
        after: async (user) => {
          await db.transaction(async (tx) => {
            await tx
              .insert(accounts)
              .values({ ownerUserId: user.id })
              .onConflictDoNothing({ target: accounts.ownerUserId });
            const [account] = await tx
              .select({ id: accounts.id })
              .from(accounts)
              .where(eq(accounts.ownerUserId, user.id));
            await tx.insert(wallets).values({ accountId: account.id }).onConflictDoNothing();
          });
        },
      },
    },
  },
  disabledPaths: ["/update-user", "/change-email", "/delete-user"],
  plugins: [
    haveIBeenPwned({
      enabled: breachCheck,
      customPasswordCompromisedMessage:
        "This password has appeared in a known data breach. Please choose a different one.",
    }),
    nextCookies(), // must be last
  ],
});
