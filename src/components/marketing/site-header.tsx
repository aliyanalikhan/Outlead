import { getSessionCookie } from "better-auth/cookies";
import { headers } from "next/headers";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { MobileNav } from "./mobile-nav";
import { NAV_LINKS } from "./nav-links";

export async function SiteHeader() {
  // Cookie presence only: this picks which button to show, it is not a security check.
  const signedIn = Boolean(getSessionCookie(await headers()));
  const demo = (
    <Button asChild className="rounded-full bg-foreground px-4 text-background hover:bg-foreground/85">
      <Link href="/#demo">Book a demo</Link>
    </Button>
  );
  return (
    <header className="sticky top-0 z-40 h-16 border-b bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-full max-w-[1320px] items-center justify-between gap-2 px-4 sm:px-8 min-[1320px]:border-x">
        <Logo />
        <nav aria-label="Main" className="hidden gap-6 md:flex">
          {NAV_LINKS.map((link) => (
            <a key={link.href} href={link.href} className="text-sm text-muted-foreground hover:text-foreground">
              {link.label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          {signedIn ? (
            <Button asChild>
              <Link href="/app">Open app</Link>
            </Button>
          ) : (
            <>
              <Button asChild variant="ghost" className="hidden md:inline-flex">
                <Link href="/login">Log in</Link>
              </Button>
              <span className="hidden md:inline-flex">{demo}</span>
              <Link href="/#demo" className="flex min-h-11 items-center md:hidden">
                <span className="rounded-full bg-foreground px-3 py-1.5 text-sm font-semibold text-background">
                  Book a demo
                </span>
              </Link>
            </>
          )}
          <span className="md:hidden">
            <MobileNav />
          </span>
        </div>
      </div>
    </header>
  );
}
