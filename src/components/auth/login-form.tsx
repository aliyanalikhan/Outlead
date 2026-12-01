"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Input } from "@/components/ui/input";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage, safeNextPath, SERVER_FAILURE } from "./auth-helpers";
import { AuthLink, Field, fieldProps, focusFirstError, FormAlert, SubmitButton } from "./auth-ui";
import { PasswordInput } from "./password-input";

export function LoginForm({ next }: { next?: string }) {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFormError("");
    const data = new FormData(event.currentTarget);
    const email = String(data.get("email") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const found = {
      email: !email
        ? "Please enter your email."
        : z.email().safeParse(email).success
          ? undefined
          : "Enter a valid email address, like jane@company.com.",
      password: password ? undefined : "Please enter your password.",
    };
    setErrors(found);
    if (focusFirstError(found)) return;

    setPending(true);
    try {
      // No callbackURL: the client would follow it itself and skip safeNextPath.
      const { error } = await authClient.signIn.email({ email, password });
      if (!error) {
        router.push(safeNextPath(next));
        router.refresh();
        return;
      }
      if (error.code === "EMAIL_NOT_VERIFIED") {
        router.push(`/verify-email?email=${encodeURIComponent(email)}`);
        return;
      }
      setFormError(authErrorMessage(error, "login"));
    } catch {
      setFormError(SERVER_FAILURE);
    }
    setPending(false);
  }

  return (
    <form method="post" noValidate onSubmit={onSubmit} className="flex flex-col gap-6">
      <FormAlert message={formError} />
      <fieldset disabled={pending} className="flex flex-col gap-4">
        <Field id="email" label="Email" error={errors.email}>
          <Input {...fieldProps("email", errors.email)} type="email" autoComplete="email" />
        </Field>
        <Field
          id="password"
          label="Password"
          error={errors.password}
          action={<AuthLink href="/forgot-password">Forgot password?</AuthLink>}
        >
          <PasswordInput {...fieldProps("password", errors.password)} autoComplete="current-password" />
        </Field>
      </fieldset>
      <SubmitButton pending={pending} label="Log in" busy="Logging in…" />
    </form>
  );
}
