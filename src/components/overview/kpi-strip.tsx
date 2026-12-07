export function KpiStrip({ items }: { items: [label: string, value: string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border bg-border lg:grid-cols-5">
      {items.map(([label, value]) => (
        <div key={label} className="bg-card px-[18px] py-4 last:odd:col-span-2 lg:last:odd:col-span-1">
          <dt className="text-[12.5px] text-muted-foreground">{label}</dt>
          <dd className="mt-1.5 text-[30px] font-medium tracking-[-0.04em] break-words">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
