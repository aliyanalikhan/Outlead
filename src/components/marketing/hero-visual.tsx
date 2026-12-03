// Deliberately generic: sample campaigns, and no figures that could read as results.
const NAV = ["Overview", "Campaigns", "Inbox", "Sent"];
const SETUP = ["Company profile", "Targeting", "Schedule", "Auto-replies"];
const KPIS = ["Emails sent", "Replies", "Reply rate", "Hot leads"];
const ROWS = [
  ["Founders at design studios", "Sending"],
  ["Event planners", "Sending"],
  ["Retail buyers", "Ready for review"],
  ["Agency owners", "Paused"],
];
const GRID = "grid grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)] items-center gap-2 px-4";

export function HeroVisual() {
  return (
    <figure className="w-full">
      <div className="overflow-hidden rounded-t-[12px] border border-b-0 bg-card text-left shadow-2xl shadow-black/10">
        <div className="flex h-10 items-center gap-1.5 border-b bg-background px-4" aria-hidden>
          {[1, 2, 3].map((dot) => (
            <span key={dot} className="size-2.5 rounded-full bg-border" />
          ))}
          <span className="mx-auto rounded-md bg-muted px-4 py-1 font-mono text-xs text-muted-foreground sm:px-10">
            yourcompany.com
          </span>
        </div>
        <div className="grid md:grid-cols-[200px_minmax(0,1fr)]">
          <div className="hidden flex-col gap-0.5 border-r bg-background p-3 text-xs text-muted-foreground md:flex">
            {NAV.map((item, i) => (
              <span key={item} className={`rounded px-2 py-1.5 ${i === 0 ? "bg-muted font-medium text-foreground" : ""}`}>
                {item}
              </span>
            ))}
            <span className="px-2 pt-4 pb-1 font-mono text-[10px] tracking-wider">SETUP</span>
            {SETUP.map((item) => (
              <span key={item} className="px-2 py-1.5">
                {item}
              </span>
            ))}
          </div>
          <div className="min-w-0 p-4 sm:p-6">
            <p className="text-base font-semibold">Overview</p>
            <dl className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border md:grid-cols-4">
              {KPIS.map((label) => (
                <div key={label} className="bg-card px-4 py-3">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="mt-3 mb-2 h-3 w-12 rounded bg-muted" aria-hidden />
                </div>
              ))}
            </dl>
            <div className="mt-4 rounded-lg border text-xs">
              <div className={`${GRID} border-b py-2 text-muted-foreground`}>
                <span>Campaign</span>
                <span>Status</span>
              </div>
              {ROWS.map(([name, status]) => (
                <div key={name} className={`${GRID} border-b py-3 last:border-b-0`}>
                  <span className="truncate font-medium">{name}</span>
                  <span className="truncate text-muted-foreground">{status}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <figcaption className="border-t py-3 text-sm text-muted-foreground">Illustration with sample data.</figcaption>
    </figure>
  );
}
