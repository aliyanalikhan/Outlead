export type SampleEmail = {
  leadId: string;
  leadFirstName: string | null;
  leadLastName: string | null;
  leadCompany: string | null;
  subject: string | null;
  body: string | null;
  senderName: string | null;
  error: string | null;
};

export function SampleEmails({ emails }: { emails: SampleEmail[] }) {
  if (emails.length === 0) {
    return <p className="text-sm text-muted-foreground">No sample emails available yet.</p>;
  }
  return (
    <div className="flex flex-col gap-3">
      {emails.slice(0, 3).map((e) => (
        <div key={e.leadId} className="rounded-lg border bg-background p-4 text-sm">
          <div className="mb-1 flex items-center justify-between text-xs text-muted-foreground">
            <span>
              To: {[e.leadFirstName, e.leadLastName].filter(Boolean).join(" ") || e.leadId}
              {e.leadCompany ? ` (${e.leadCompany})` : ""}
            </span>
            {e.senderName && <span>From: {e.senderName}</span>}
          </div>
          {e.error ? (
            <p className="text-xs text-muted-foreground">Preview is still rendering. Refresh in a moment.</p>
          ) : (
            <>
              <p className="font-medium">{e.subject ?? "(No subject)"}</p>
              <pre className="mt-2 whitespace-pre-wrap font-sans text-muted-foreground">{e.body ?? ""}</pre>
            </>
          )}
        </div>
      ))}
    </div>
  );
}
