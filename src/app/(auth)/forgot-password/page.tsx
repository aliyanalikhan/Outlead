"use client";

import { MailCheck } from "lucide-react";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { authErrorMessage } from "@/components/auth/auth-helpers";
import {
  AuthCard,
  AuthLink,
  Field,
  fieldProps,
  focusFirstError,
  FormAlert,
  SubmitButton,
} from "@/components/auth/auth-ui";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";

export default function ForgotPasswordPage() {
  const [emailError, setEmailError] = useState<string>();
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);
  const [sentTo, setSentTo] = useState("");

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFormError("");
    const email = String(new FormData(event.currentTarget).get("email") ?? "").trim();
    const invalid = z.email().safeParse(email).success
      ? undefined
      : "Enter a valid email address, like jane@company.com.";
    setEmailError(invalid);
    if (focusFirstError({ email: invalid })) return;

    setPending(true);
    // Every outcome except the rate limit looks the same, so nobody can probe for accounts.
    const error = await authClient
      .requestPasswordReset({ email, redirectTo: "/reset-password" })
      .then((result) => result.error)
      .catch(() => null);
    setPending(false);
    if (error?.status === 429) setFormError(authErrorMessage(error, "email"));
    else setSentTo(email);
  }

  if (sentTo) {
    return (
      <AuthCard
        title="Check your inbox"
        icon={MailCheck}
        footer={<AuthLink href="/login">Back to log in</AuthLink>}
      >
        <p className="text-base text-muted-foreground">
          If an account exists for{" "}
          <strong className="font-semibold break-all text-foreground">{sentTo}</strong>, you&apos;ll get a
          reset link in a minute. The link expires in 1 hour.
        </p>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Reset your password"
      subtitle="Enter your account email and we'll send you a link to set a new password."
      footer={
        <>
          Remembered it? <AuthLink href="/login">Back to log in</AuthLink>
        </>
      }
    >
      <form method="post" noValidate onSubmit={onSubmit} className="flex flex-col gap-6">
        <FormAlert message={formError} />
        <fieldset disabled={pending}>
          <Field id="email" label="Email" error={emailError}>
            <Input {...fieldProps("email", emailError)} type="email" autoComplete="email" />
          </Field>
        </fieldset>
        <SubmitButton pending={pending} label="Send reset link" busy="Sending…" />
      </form>
    </AuthCard>
  );
}
