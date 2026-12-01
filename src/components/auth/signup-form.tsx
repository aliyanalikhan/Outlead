"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { POLICY_VERSION } from "@/content/legal/version";
import { authClient } from "@/lib/auth-client";

const SERVER_FAILURE =
  "Something went wrong on our side. Please try again in a moment. If it keeps happening, email business@designkhan.com.";

function errorMessage(error: { status: number; code?: string; message?: string }) {
  if (error.status === 429) return "Too many failed attempts. Please wait a few minutes and try again.";
  if (error.code === "PASSWORD_TOO_SHORT") return "Use at least 8 characters.";
  if (error.status >= 500) return SERVER_FAILURE;
  return error.message || SERVER_FAILURE;
}

const FIELDS = [
  { name: "name", label: "Full name", type: "text", autoComplete: "name" },
  { name: "company", label: "Company name", type: "text", autoComplete: "organization" },
  { name: "email", label: "Work email", type: "email", autoComplete: "email" },
  { name: "password", label: "Password", type: "password", autoComplete: "new-password" },
] as const;

const LEGAL_LINK = { target: "_blank", rel: "noopener", className: "underline" } as const;

export function SignupForm() {
  const router = useRouter();
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    if (!accepted) {
      setError("Please accept the terms to create your account.");
      return;
    }
    const data = new FormData(event.currentTarget);
    const value = (name: string) => String(data.get(name) ?? "");
    const email = value("email");
    setPending(true);
    try {
      const result = await authClient.signUp.email({
        name: value("name"),
        email,
        password: value("password"),
        company: value("company"),
        termsVersion: POLICY_VERSION,
        callbackURL: "/verify-email/result",
      });
      if (result.error) {
        setError(errorMessage(result.error));
        setPending(false);
        return;
      }
      router.push(`/verify-email?email=${encodeURIComponent(email)}`);
    } catch {
      setError(SERVER_FAILURE);
      setPending(false);
    }
  }

  return (
    // method="post" keeps the password out of the URL if the form submits before JavaScript loads.
    <form method="post" onSubmit={onSubmit} className="flex flex-col gap-4">
      {FIELDS.map((field) => (
        <div key={field.name} className="flex flex-col gap-2">
          <Label htmlFor={field.name}>{field.label}</Label>
          <Input
            id={field.name}
            name={field.name}
            type={field.type}
            autoComplete={field.autoComplete}
            required
          />
        </div>
      ))}
      <div className="flex items-start gap-2">
        <Checkbox
          id="terms"
          checked={accepted}
          onCheckedChange={(checked) => setAccepted(checked === true)}
        />
        <Label htmlFor="terms" className="block leading-5 font-normal">
          I agree to the{" "}
          <Link href="/terms" {...LEGAL_LINK}>
            Terms of Service
          </Link>
          ,{" "}
          <Link href="/privacy" {...LEGAL_LINK}>
            Privacy Policy
          </Link>{" "}
          and{" "}
          <Link href="/acceptable-use" {...LEGAL_LINK}>
            Acceptable Use Policy
          </Link>
          .
        </Label>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
    </form>
  );
}
