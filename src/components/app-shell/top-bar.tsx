import Link from "next/link";
import { Button } from "@/components/ui/button";

export function TopBar({ domain, creditLabel }: { domain: string | null; creditLabel: string }) {
  return (
    <header className="hidden h-14 items-center justify-between border-b bg-card px-8 md:flex">
      <p className="truncate text-sm font-semibold">{domain ?? "Outlead"}</p>
      <div className="flex items-center gap-3">
        <p className="font-mono text-sm tabular-nums">{`Credit: ${creditLabel}`}</p>
        <Button asChild size="sm" variant="outline">
          <Link href="/app/billing">Top up</Link>
        </Button>
      </div>
    </header>
  );
}
