import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthCard, AuthLink } from "@/components/auth/auth-ui";
import { SignupForm } from "@/components/auth/signup-form";
import { getSession } from "@/server/session";

export const metadata: Metadata = { title: "Create your account" };

export default async function SignupPage() {
  if (await getSession()) redirect("/app");
  return (
    <AuthCard
      title="Create your Outlead account"
      subtitle="Find leads and run AI outreach from one place."
      footer={
        <>
          Already have an account? <AuthLink href="/login">Log in</AuthLink>
        </>
      }
    >
      <SignupForm />
    </AuthCard>
  );
}
