import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Logo } from "./logo";

/** Centred card used by the 404 and error pages. */
export function StatusScreen({ title, body }: { title: string; body: string }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-6 bg-[#FAFAFA] p-4">
      <Logo />
      <div className="flex w-full max-w-[400px] flex-col gap-4 rounded-[12px] border bg-card p-6 text-center shadow-sm sm:p-8">
        <h1 className="text-2xl leading-[30px] font-semibold">{title}</h1>
        <p className="text-base text-[#52525B]">{body}</p>
        <Button asChild className="h-10 text-base font-semibold">
          <Link href="/">Go to homepage</Link>
        </Button>
      </div>
    </main>
  );
}
