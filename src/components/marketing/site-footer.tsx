import Link from "next/link";
import { Logo } from "@/components/brand/logo";

const COLUMNS = [
  {
    title: "Product",
    links: [
      { href: "/#how", label: "How it works" },
      { href: "/#features", label: "Features" },
      { href: "/pricing", label: "Pricing" },
    ],
  },
  {
    title: "Account",
    links: [
      { href: "/#demo", label: "Book a demo" },
      { href: "/login", label: "Log in" },
      { href: "/signup", label: "Sign up" },
    ],
  },
  {
    title: "Legal",
    links: [
      { href: "/terms", label: "Terms of Service" },
      { href: "/privacy", label: "Privacy Policy" },
      { href: "/acceptable-use", label: "Acceptable Use Policy" },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="border-t">
      <div className="mx-auto grid max-w-[1320px] text-sm md:grid-cols-[2fr_1fr_1fr_1fr] min-[1320px]:border-x">
        <div className="flex flex-col gap-3 px-4 py-10 sm:px-8">
          <Logo className="self-start" />
          <p className="text-muted-foreground">AI outbound that finds your buyers and writes the first email.</p>
          <p className="text-muted-foreground">© 2026 Design Khan. All rights reserved.</p>
        </div>
        {COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title} className="flex flex-col gap-3 border-t px-4 py-10 sm:px-8 md:border-t-0 md:border-l">
            <span className="font-mono text-[11px] tracking-wider text-muted-foreground uppercase">{column.title}</span>
            {column.links.map((link) => (
              <Link key={link.href} href={link.href} className="hover:text-primary">
                {link.label}
              </Link>
            ))}
          </nav>
        ))}
      </div>
    </footer>
  );
}
