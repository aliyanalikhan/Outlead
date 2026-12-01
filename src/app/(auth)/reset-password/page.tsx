"use client";

import { useRouter } from "next/navigation";
import { use, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { authErrorMessage, SERVER_FAILURE } from "@/components/auth/auth-helpers";
import {
  AuthCard,
  AuthLink,
  Field,
  fieldProps,
  focusFirstError,
  FormAlert,
  SubmitButton,
} from "@/components/auth/auth-ui";
import { ExpiredLink } from "@/components/auth/expired-link";
import { PasswordInput } from "@/components/auth/password-input";
import { authClient } from "@/lib/auth-client";

export default function ResetPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string | string[]; error?: string | string[] }>;
}) {
  const { token, error: linkError } = use(searchParams);
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);
  const [expired, setExpired] = useState(false);

  if (expired || linkError !== undefined || typeof token !== "string" || !token) {
    return (
      <ExpiredLink
        title="This reset link has expired"
        body="Reset links expire after 1 hour. Request a new one to continue."
        href="/forgot-password"
      />
    );
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFormError("");
    const data = new FormData(event.currentTarget);
    const password = String(data.get("password") ?? "");
    const confirm = String(data.get("confirm") ?? "");
    const found = {
      password: password.length >= 8 ? undefined : "Use at least 8 characters.",
      confirm: confirm === password ? undefined : "Passwords don't match.",
    };
    setErrors(found);
    if (focusFirstError(found)) return;

    setPending(true);
    try {
      const { error } = await authClient.resetPassword({ newPassword: password, token: token as string });
      if (!error) {
        toast.success("Password updated. Log in with your new password.");
        router.push("/login");
        return;
      }
      if (error.code === "INVALID_TOKEN") setExpired(true);
      else setFormError(authErrorMessage(error, "reset"));
    } catch {
      setFormError(SERVER_FAILURE);
    }
    setPending(false);
  }

  return (
    <AuthCard title="Choose a new password" footer={<AuthLink href="/login">Back to log in</AuthLink>}>
      <form method="post" noValidate onSubmit={onSubmit} className="flex flex-col gap-6">
        <FormAlert message={formError} />
        <fieldset disabled={pending} className="flex flex-col gap-4">
          <Field id="password" label="New password" error={errors.password} helper="At least 8 characters.">
            <PasswordInput {...fieldProps("password", errors.password, true)} autoComplete="new-password" />
          </Field>
          <Field id="confirm" label="Confirm password" error={errors.confirm}>
            <PasswordInput {...fieldProps("confirm", errors.confirm)} autoComplete="new-password" />
          </Field>
        </fieldset>
        <SubmitButton pending={pending} label="Update password" busy="Updating…" />
      </form>
    </AuthCard>
  );
}
