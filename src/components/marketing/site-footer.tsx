import Link from "next/link";
import { Logo } from "@/components/brand/logo";

const LINKS = [
  { href: "/terms", label: "Terms of Service" },
  { href: "/privacy", label: "Privacy Policy" },
  { href: "/acceptable-use", label: "Acceptable Use Policy" },
  { href: "/#demo", label: "Book a demo" },
  { href: "/login", label: "Log in" },
];

export function SiteFooter() {
  return (
    <footer className="border-t bg-sidebar py-12">
      <div className="mx-auto flex max-w-[1120px] flex-col gap-6 px-4 sm:px-6">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:gap-4">
          <Logo />
          <p className="text-sm text-muted-foreground">AI outbound that finds your buyers and writes the first email.</p>
        </div>
        <nav aria-label="Footer" className="flex flex-col gap-3 md:flex-row md:flex-wrap md:gap-6">
          {LINKS.map((link) => (
            <Link key={link.href} href={link.href} className="text-sm text-muted-foreground hover:text-foreground">
              {link.label}
            </Link>
          ))}
        </nav>
        <p className="text-sm text-muted-foreground">© 2026 Design Khan. All rights reserved.</p>
      </div>
    </footer>
  );
}
