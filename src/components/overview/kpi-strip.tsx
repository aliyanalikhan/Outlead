export function KpiStrip({ items }: { items: [label: string, value: string][] }) {
  return (
    <dl className="grid grid-cols-2 border-t border-b border-t-foreground sm:grid-cols-3 lg:grid-cols-5">
      {items.map(([label, value]) => (
        <div key={label} className="mr-5 border-r py-4 pr-5 last:border-r-0">
          <dt className="text-[13px] text-muted-foreground">{label}</dt>
          <dd className="mt-1.5 text-4xl font-medium tracking-[-0.045em] break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
