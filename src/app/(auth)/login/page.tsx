import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard, AuthLink, FormAlert } from "@/components/auth/auth-ui";
import { LoginForm } from "@/components/auth/login-form";
import { getSession } from "@/server/session";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ reason?: string | string[]; next?: string | string[] }>;
}) {
  if (await getSession()) redirect("/app");
  const { reason, next } = await searchParams;
  return (
    <AuthCard
      title="Log in to Outlead"
      subtitle="Welcome back."
      footer={
        <>
          New to Outlead? <AuthLink href="/signup">Create an account</AuthLink>
        </>
      }
    >
      {reason === "expired" && (
        <FormAlert neutral message="Your session has ended. Please log in again." />
      )}
      <LoginForm next={typeof next === "string" ? next : undefined} />
    </AuthCard>
  );
}
