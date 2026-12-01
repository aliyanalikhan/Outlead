import "server-only";
import { getSessionCookie } from "better-auth/cookies";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { auth } from "@/lib/auth";

export const getSession = cache(async () => auth.api.getSession({ headers: await headers() }));

export async function requireUser() {
  const session = await getSession();
  if (!session) {
    // A cookie without a valid session means it expired or was revoked.
    redirect(getSessionCookie(await headers()) ? "/login?reason=expired" : "/login");
  }
  return session.user;
}
