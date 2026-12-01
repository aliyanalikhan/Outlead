"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { z } from "zod";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { POLICY_VERSION } from "@/content/legal/version";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage, SERVER_FAILURE } from "./auth-helpers";
import { Field, fieldProps, focusFirstError, FormAlert, LINK, SubmitButton } from "./auth-ui";
import { PasswordInput } from "./password-input";

const LEGAL_LINK = { target: "_blank", rel: "noopener", className: LINK } as const;

export function SignupForm() {
  const router = useRouter();
  const [accepted, setAccepted] = useState(false);
  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFormError("");
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "");
    const name = value("name").trim();
    const company = value("company").trim();
    const email = value("email").trim();
    const password = value("password");
    // Key order is focus order.
    const found = {
      name: name ? undefined : "Please enter your full name.",
      company: company ? undefined : "Please enter your company name.",
      email: z.email().safeParse(email).success
        ? undefined
        : "Enter a valid email address, like jane@company.com.",
      password: password.length >= 8 ? undefined : "Use at least 8 characters.",
      terms: accepted ? undefined : "Please accept the terms to create your account.",
    };
    setErrors(found);
    if (focusFirstError(found)) return;

    setPending(true);
    try {
      const { error } = await authClient.signUp.email({
        name,
        email,
        password,
        company,
        termsVersion: POLICY_VERSION,
        callbackURL: "/verify-email/result",
      });
      if (!error) {
        // The same for new and already-registered addresses.
        router.push(`/verify-email?email=${encodeURIComponent(email)}`);
        return;
      }
      setFormError(authErrorMessage(error, "signup"));
    } catch {
      setFormError(SERVER_FAILURE);
    }
    setPending(false);
  }

  return (
    // method="post" keeps the password out of the URL if the form submits before JavaScript loads.
    <form method="post" noValidate onSubmit={onSubmit} className="flex flex-col gap-6">
      <FormAlert message={formError} />
      <fieldset disabled={pending} className="flex flex-col gap-4">
        <Field id="name" label="Full name" error={errors.name}>
          <Input {...fieldProps("name", errors.name)} autoComplete="name" maxLength={200} />
        </Field>
        <Field id="company" label="Company name" error={errors.company}>
          <Input {...fieldProps("company", errors.company)} autoComplete="organization" maxLength={200} />
        </Field>
        <Field id="email" label="Work email" error={errors.email}>
          <Input {...fieldProps("email", errors.email)} type="email" autoComplete="email" />
        </Field>
        <Field id="password" label="Password" error={errors.password} helper="At least 8 characters.">
          <PasswordInput {...fieldProps("password", errors.password, true)} autoComplete="new-password" />
        </Field>
        <div className="flex flex-col gap-1">
          <div className="flex items-start gap-2">
            <Checkbox
              id="terms"
              className="mt-0.5"
              checked={accepted}
              onCheckedChange={(checked) => setAccepted(checked === true)}
              aria-invalid={errors.terms ? true : undefined}
              aria-describedby={errors.terms ? "terms-error" : undefined}
            />
            <Label htmlFor="terms" className="block text-sm leading-5 font-normal">
              I agree to the{" "}
              <a href="/terms" {...LEGAL_LINK}>
                Terms of Service
              </a>
              ,{" "}
              <a href="/privacy" {...LEGAL_LINK}>
                Privacy Policy
              </a>{" "}
              and{" "}
              <a href="/acceptable-use" {...LEGAL_LINK}>
                Acceptable Use Policy
              </a>
              .
            </Label>
          </div>
          {errors.terms && (
            <p id="terms-error" className="text-sm text-destructive">
              {errors.terms}
            </p>
          )}
        </div>
      </fieldset>
      <SubmitButton pending={pending} label="Create account" busy="Creating account…" />
    </form>
  );
}
