export type SampleEmail = {
  leadFirstName: string | null;
  leadLastName: string | null;
  leadCompany: string | null;
  subject: string | null;
  body: string | null;
  senderName: string | null;
  error: string | null;
};

const NOTE: Record<string, string> = {
  render_later: "Written just before it is sent.",
  no_leads_yet: "No leads yet to preview.",
  my_copy_skipped: "Skipped by your own copy settings.",
  generation_failed: "Couldn't preview this one.",
};

/** Lead and email text comes from third parties: it is only ever rendered as text. */
export function SampleEmails({ emails }: { emails: SampleEmail[] }) {
  if (emails.length === 0) return <p className="text-sm text-muted-foreground">No preview yet.</p>;
  return (
    <ul className="flex flex-col gap-3">
      {emails.slice(0, 3).map((e, i) => (
        <li key={i} className="rounded-lg border bg-background p-4 text-sm">
          <div className="mb-1 flex flex-wrap justify-between gap-2 text-xs text-muted-foreground">
            <span>
              To: {[e.leadFirstName, e.leadLastName].filter(Boolean).join(" ") || "A lead"}
              {e.leadCompany ? ` (${e.leadCompany})` : ""}
            </span>
            {e.senderName && <span>From: {e.senderName}</span>}
          </div>
          {e.error ? (
            <p className="text-muted-foreground">{NOTE[e.error]}</p>
          ) : (
            <>
              <p className="font-medium break-words">{e.subject ?? "(No subject)"}</p>
              <p className="mt-2 break-words whitespace-pre-wrap text-muted-foreground">{e.body}</p>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
