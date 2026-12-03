"use client";

import { LogOut } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { SERVER_FAILURE } from "@/components/auth/auth-helpers";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { authClient } from "@/lib/auth-client";

// Pages that have no tab of their own.
const MORE = [
  ["Leads", "/app/leads"],
  ["Sent", "/app/sent"],
  ["Hot leads", "/app/hot-leads"],
  ["Analytics", "/app/analytics"],
  ["Suppression", "/app/suppression"],
  ["Billing", "/app/billing"],
  ["Settings", "/app/settings"],
] as const;

const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => Array.from(word)[0].toUpperCase())
    .join("");

export function UserMenu({ name, email }: { name: string; email: string }) {
  const router = useRouter();

  async function logOut() {
    const failed = await authClient
      .signOut()
      .then((result) => Boolean(result.error))
      .catch(() => true);
    // Never claim a logout that did not happen.
    if (failed) return void toast.error(SERVER_FAILURE);
    toast("You're logged out.");
    router.push("/login");
    router.refresh();
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`Account menu for ${name}`}
        className="flex size-11 shrink-0 items-center justify-center rounded-full"
      >
        <Avatar className="size-7">
          <AvatarFallback className="bg-foreground text-[11px] font-semibold text-background">
            {initials(name)}
          </AvatarFallback>
        </Avatar>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-64">
        <DropdownMenuLabel className="text-sm font-normal break-all text-muted-foreground">{email}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        {MORE.map(([label, href]) => (
          <DropdownMenuItem key={href} asChild className="text-sm">
            <Link href={href}>{label}</Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={logOut} className="text-sm">
          <LogOut aria-hidden />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
