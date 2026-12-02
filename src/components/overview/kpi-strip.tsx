export function KpiStrip({
  emailsSent,
  replies,
  replyRatePct,
  hotLeads,
}: {
  emailsSent: number;
  replies: number;
  replyRatePct: number;
  hotLeads: number;
}) {
  return (
    <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      {[
        ["7-day emails sent", String(emailsSent)],
        ["7-day replies", String(replies)],
        ["Reply rate", `${replyRatePct.toFixed(1)}%`],
        ["Hot leads", String(hotLeads)],
      ].map(([label, value]) => (
        <div key={label} className="rounded-[12px] border bg-card p-5">
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="mt-1 text-2xl font-semibold">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
