import Link from "next/link";
import { LINK } from "@/components/auth/auth-ui";
import { statusLabel } from "@/lib/review";

/** Switches the campaign a page shows. With `allLabel`, the first choice is every campaign. */
export function CampaignPicker({
  campaigns,
  selected,
  basePath,
  allLabel,
}: {
  campaigns: { id: number; name: string; status: string | null }[];
  selected: number | null;
  basePath: string;
  allLabel?: string;
}) {
  if (campaigns.length < 2 && !allLabel) {
    return campaigns[0] ? <p className="mb-6 text-sm text-muted-foreground">Campaign: {campaigns[0].name}</p> : null;
  }
  const link = (href: string, current: boolean, text: string) => (
    <Link
      href={href}
      aria-current={current ? "true" : undefined}
      className={current ? "font-semibold underline underline-offset-4" : LINK}
    >
      {text}
    </Link>
  );
  return (
    <nav aria-label="Campaign" className="mb-6">
      <ul className="flex flex-wrap gap-x-4 gap-y-2 text-sm">
        {allLabel && <li>{link(basePath, selected === null, allLabel)}</li>}
        {campaigns.map((c) => (
          <li key={c.id}>
            {link(`${basePath}?campaign=${c.id}`, c.id === selected, `${c.name} · ${statusLabel(c.status)}`)}
          </li>
        ))}
      </ul>
    </nav>
  );
}
