const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const label = (day: string) =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });

export function SpendChart({ days }: { days: { day: string; micros: number }[] }) {
  const max = Math.max(...days.map((d) => d.micros), 1);
  const points = days.map((d, i) => `${(i * 700) / Math.max(days.length - 1, 1)},${176 - (d.micros / max) * 168}`).join(" ");
  return (
    <section aria-labelledby="spend-title" className="min-w-0 rounded-[10px] border bg-card px-[18px] py-4">
      <h2 id="spend-title" className="font-semibold">
        Email spend, last 14 days
      </h2>
      <svg viewBox="0 0 700 180" preserveAspectRatio="none" className="mt-3.5 block h-[180px] w-full border-b" aria-hidden>
        {[8, 64, 120].map((y) => (
          <line key={y} x1="0" x2="700" y1={y} y2={y} className="stroke-border" strokeDasharray="4 4" />
        ))}
        <polyline points={points} fill="none" className="stroke-foreground" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
      </svg>
      <ul className="sr-only">
        {days.map((d) => (
          <li key={d.day}>
            {label(d.day)}: {usd.format(d.micros / 1_000_000)}
          </li>
        ))}
      </ul>
      <div className="mt-2 flex justify-between font-mono text-[11px] text-muted-foreground">
        {[days[0], days[Math.floor(days.length / 2)], days[days.length - 1]].map((d) => (
          <span key={d.day}>{label(d.day)}</span>
        ))}
      </div>
    </section>
  );
}
