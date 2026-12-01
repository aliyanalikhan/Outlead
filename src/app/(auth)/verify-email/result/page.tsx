"use client";

import { MailCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { use, useEffect } from "react";
import { toast } from "sonner";
import { AuthCard } from "@/components/auth/auth-ui";
import { ExpiredLink } from "@/components/auth/expired-link";

export default function VerifyEmailResultPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string | string[] }>;
}) {
  const failed = use(searchParams).error !== undefined;
  const router = useRouter();

  useEffect(() => {
    if (failed) return;
    // The id stops a repeated effect from showing the toast twice.
    toast.success("Email verified. Welcome to Outlead.", { id: "email-verified" });
    router.replace("/app");
  }, [failed, router]);

  if (!failed) return <AuthCard title="Email verified" icon={MailCheck} />;
  return (
    <ExpiredLink
      title="This link has expired"
      body="Verification links expire after 24 hours. Request a new one and we'll send it right away."
      href="/login"
    />
  );
}
