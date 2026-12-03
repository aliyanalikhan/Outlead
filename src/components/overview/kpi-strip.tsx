type Data = { emailsSent: number; replies: number; replyRate: number; hotLeads: number };

export function KpiStrip({ data }: { data: Data }) {
  return (
    <div>
      <p className="mb-2 text-sm text-muted-foreground">Last 7 days</p>
      <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Emails sent", data.emailsSent.toLocaleString("en-US")],
          ["Replies", data.replies.toLocaleString("en-US")],
          ["Reply rate", `${data.replyRate.toFixed(1)}%`],
          ["Hot leads", data.hotLeads.toLocaleString("en-US")],
        ].map(([label, value]) => (
          <div key={label} className="rounded-[12px] border bg-card p-5">
            <dt className="text-sm text-muted-foreground">{label}</dt>
            <dd className="mt-1 font-mono text-2xl font-semibold">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
