const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const label = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
const spent = (d: { day: string; micros: number }) => `${label(d.day)}: ${usd.format(d.micros / 1_000_000)}`;

export function SpendChart({ days }: { days: { day: string; micros: number }[] }) {
  const max = Math.max(...days.map((d) => d.micros), 1);
  return (
    <section aria-labelledby="spend-title" className="rounded-xl border bg-card p-5">
      <h2 id="spend-title" className="text-sm font-semibold">
        Email spend, last 14 days
      </h2>
      <ol className="mt-4 flex h-[170px] gap-1.5 border-b">
        {days.map((d) => (
          <li key={d.day} title={spent(d)} className="flex h-full flex-1 items-end">
            <span aria-hidden className="w-full rounded-t-sm bg-foreground" style={{ height: `${(d.micros / max) * 100}%` }} />
            <span className="sr-only">{spent(d)}</span>
          </li>
        ))}
      </ol>
      <div className="mt-2 flex justify-between font-mono text-[11px] text-muted-foreground">
        {[days[0], days[Math.floor(days.length / 2)], days[days.length - 1]].map((d) => (
          <span key={d.day}>{label(d.day)}</span>
        ))}
      </div>
    </section>
  );
}
