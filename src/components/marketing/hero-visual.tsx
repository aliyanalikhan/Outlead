import { ArrowRight } from "lucide-react";

// Deliberately generic: sample data, not real people or companies.
const LEADS = [
  { initials: "AM", name: "Alex M.", role: "Head of Sales", company: "Example Co", badge: "Hot lead" },
  { initials: "SR", name: "Sam R.", role: "Founder", company: "Sample Studio", badge: "Reply" },
  { initials: "JT", name: "Jo T.", role: "Marketing Lead", company: "Demo Labs", badge: "Reply" },
];

export function HeroVisual() {
  return (
    <figure className="mx-auto w-full max-w-[960px]">
      <div className="overflow-hidden rounded-[12px] border bg-card text-left">
        <div className="flex gap-1 border-b p-3" aria-hidden>
          {[1, 2, 3].map((dot) => (
            <span key={dot} className="size-2 rounded-full bg-secondary" />
          ))}
        </div>
        <div className="flex flex-col gap-4 p-4 sm:p-6">
          <div className="flex items-center justify-between gap-2 rounded-lg border px-4 py-2 text-base">
            <span className="font-mono text-sm">yourcompany.com</span>
            <ArrowRight className="size-4 text-primary" aria-hidden />
          </div>
          <ul className="flex flex-col divide-y">
            {LEADS.map((lead) => (
              <li key={lead.initials} className="flex items-center gap-3 py-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary text-sm font-semibold text-foreground">
                  {lead.initials}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-semibold">{lead.name}</span>
                  <span className="block truncate text-sm text-muted-foreground">
                    {lead.role} — {lead.company}
                  </span>
                </span>
                <span className="shrink-0 rounded-full bg-sidebar-accent px-2 py-1 text-sm font-semibold text-primary">
                  {lead.badge}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
      <figcaption className="mt-2 text-sm text-muted-foreground">Illustration with sample data.</figcaption>
    </figure>
  );
}
