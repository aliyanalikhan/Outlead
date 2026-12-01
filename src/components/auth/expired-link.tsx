import { CircleAlert } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { AuthCard, AuthLink } from "./auth-ui";

export function ExpiredLink({ title, body, href }: { title: string; body: string; href: string }) {
  return (
    <AuthCard
      title={title}
      icon={CircleAlert}
      tone="neutral"
      footer={<AuthLink href="/login">Back to log in</AuthLink>}
    >
      <p className="text-base text-muted-foreground">{body}</p>
      <Button asChild className="w-full">
        <Link href={href}>Request a new link</Link>
      </Button>
    </AuthCard>
  );
}
