import { CircleAlert, Info, Loader2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

export const LINK = "text-primary underline-offset-4 hover:underline";

export function AuthLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={LINK}>
      {children}
    </Link>
  );
}

/** The card every auth screen shares. With an icon, the content is centred. */
export function AuthCard({
  title,
  subtitle,
  icon: Icon,
  tone = "accent",
  footer,
  children,
}: {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  tone?: "accent" | "neutral";
  footer?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="flex w-full max-w-[400px] flex-col gap-4">
      <div
        className={cn(
          "flex flex-col gap-6 rounded-[12px] border bg-card p-6 shadow-sm sm:p-8",
          Icon && "text-center",
        )}
      >
        <div className="flex flex-col gap-2">
          {Icon && (
            <span
              className={cn(
                "mx-auto mb-2 flex size-12 items-center justify-center rounded-full",
                tone === "accent" ? "bg-sidebar-accent text-primary" : "bg-muted text-muted-foreground",
              )}
            >
              <Icon className="size-6" aria-hidden />
            </span>
          )}
          <h1 className="text-2xl leading-[30px] font-semibold">{title}</h1>
          {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        {children}
      </div>
      {footer && <p className="text-center text-sm text-muted-foreground">{footer}</p>}
    </div>
  );
}

export function FormAlert({ message, neutral = false }: { message: string; neutral?: boolean }) {
  if (!message) return null;
  return (
    <Alert
      role={neutral ? "status" : "alert"}
      variant={neutral ? "default" : "destructive"}
      className={neutral ? undefined : "border-destructive/40 bg-destructive/10"}
    >
      {neutral ? <Info aria-hidden /> : <CircleAlert aria-hidden />}
      <AlertDescription className={neutral ? undefined : "text-destructive"}>{message}</AlertDescription>
    </Alert>
  );
}

/** Spread onto the input so it is tied to its helper or error text. */
export const fieldProps = (id: string, error?: string, hasHelper = false) => ({
  id,
  name: id,
  "aria-invalid": error ? true : undefined,
  "aria-describedby": error ? `${id}-error` : hasHelper ? `${id}-helper` : undefined,
});

export function Field({
  id,
  label,
  error,
  helper,
  action,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  helper?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2 text-left">
      <div className="flex items-center justify-between gap-2 text-sm">
        <Label htmlFor={id} className="font-semibold">
          {label}
        </Label>
        {action}
      </div>
      <div className="flex flex-col gap-1">
        {children}
        {error ? (
          <p id={`${id}-error`} className="text-sm text-destructive">
            {error}
          </p>
        ) : (
          helper && (
            <p id={`${id}-helper`} className="text-sm text-muted-foreground">
              {helper}
            </p>
          )
        )}
      </div>
    </div>
  );
}

export function SubmitButton({ pending, label, busy }: { pending: boolean; label: string; busy: string }) {
  return (
    <Button type="submit" disabled={pending} className="w-full">
      {pending && <Loader2 className="animate-spin" aria-hidden />}
      {pending ? busy : label}
    </Button>
  );
}

/** Moves focus to the first field with an error. Returns true when there is one. */
export function focusFirstError(errors: Record<string, string | undefined>) {
  const first = Object.keys(errors).find((id) => errors[id]);
  if (first) document.getElementById(first)?.focus();
  return Boolean(first);
}
