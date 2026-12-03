// Deliberately generic: sample data, not real people, companies or results.
const NAV = ["Overview", "Campaigns", "Inbox", "Sent"];
const SETUP = ["Company profile", "Targeting", "Schedule", "Auto-replies"];
const KPIS = [
  ["Emails sent", "240"],
  ["Replies", "12"],
  ["Reply rate", "5.0%"],
  ["Hot leads", "3"],
];
const ROWS = [
  ["Founders at design studios", "Sending", "120", "2"],
  ["Event planners", "Sending", "90", "1"],
  ["Retail buyers", "Ready for review", "0", "0"],
  ["Agency owners", "Paused", "30", "0"],
];
const GRID = "grid grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_48px_40px] items-center gap-2 px-4";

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
              {KPIS.map(([label, value]) => (
                <div key={label} className="bg-card px-4 py-3">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className="font-mono text-2xl font-medium tracking-tight">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="mt-4 rounded-lg border text-xs">
              <div className={`${GRID} border-b py-2 text-muted-foreground`}>
                <span>Campaign</span>
                <span>Status</span>
                <span className="text-right">Sent</span>
                <span className="text-right">Hot</span>
              </div>
              {ROWS.map(([name, status, sent, hot]) => (
                <div key={name} className={`${GRID} border-b py-3 last:border-b-0`}>
                  <span className="truncate font-medium">{name}</span>
                  <span className="truncate text-muted-foreground">{status}</span>
                  <span className="text-right font-mono">{sent}</span>
                  <span className="text-right font-mono">{hot}</span>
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
