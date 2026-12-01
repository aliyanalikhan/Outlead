"use client";

import { MailCheck } from "lucide-react";
import { use, useEffect, useState } from "react";
import { toast } from "sonner";
import { authErrorMessage, SERVER_FAILURE } from "@/components/auth/auth-helpers";
import { AuthCard, AuthLink, FormAlert } from "@/components/auth/auth-ui";
import { Button } from "@/components/ui/button";
import { authClient } from "@/lib/auth-client";

export default function VerifyEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string | string[] }>;
}) {
  const param = use(searchParams).email;
  const email = typeof param === "string" && param ? param : undefined;
  const [seconds, setSeconds] = useState(0);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setTimeout(() => setSeconds(seconds - 1), 1000);
    return () => clearTimeout(timer);
  }, [seconds]);

  async function resend(address: string) {
    setError("");
    setSending(true);
    try {
      const result = await authClient.sendVerificationEmail({
        email: address,
        callbackURL: "/verify-email/result",
      });
      if (result.error) setError(authErrorMessage(result.error, "email"));
      else {
        toast.success("Verification email sent.");
        setSeconds(60);
      }
    } catch {
      setError(SERVER_FAILURE);
    }
    setSending(false);
  }

  return (
    <AuthCard
      title="Check your inbox"
      icon={MailCheck}
      footer={
        <>
          Wrong email? <AuthLink href="/signup">Sign up again</AuthLink>
        </>
      }
    >
      <FormAlert message={error} />
      <p className="text-base text-muted-foreground">
        We sent a verification link to{" "}
        {email ? <strong className="font-semibold break-all text-foreground">{email}</strong> : "your email address"}
        . Click it to activate your account. It can take a minute to arrive; check spam if you
        don&apos;t see it.
      </p>
      <div className="flex flex-col gap-4">
        {email && (
          <Button
            variant="outline"
            className="w-full"
            disabled={sending || seconds > 0}
            onClick={() => resend(email)}
          >
            {seconds > 0 ? `Resend in ${seconds}s` : "Resend email"}
          </Button>
        )}
        <p className="text-sm">
          <AuthLink href="/login">Back to log in</AuthLink>
        </p>
      </div>
    </AuthCard>
  );
}
