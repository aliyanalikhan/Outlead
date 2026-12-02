import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageTitle } from "@/components/app-shell/page-title";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { LeadStatusForm, ReplyForm } from "@/components/inbox/thread-controls";
import { Badge } from "@/components/ui/badge";
import { ensureAccount } from "@/db/ensure-account";
import { getThread } from "@/server/gateway";
import { NotFound } from "@/server/gateway/errors";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Conversation" };

export default async function ThreadPage({
  params,
}: {
  params: Promise<{ campaignId: string; personId: string }>;
}) {
  const { campaignId: rawCid, personId } = await params;
  const campaignId = Number(rawCid);
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);

  let thread;
  try {
    thread = await getThread(accountId, campaignId, personId);
  } catch (error) {
    if (error instanceof NotFound) notFound();
    throw error;
  }

  return (
    <>
      <div className="mb-2">
        <Link href="/app/inbox" className={`text-sm ${LINK}`}>
          ← Back to inbox
        </Link>
      </div>
      <PageTitle>{thread.lead.name ?? thread.lead.email ?? personId}</PageTitle>

      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="flex flex-col gap-4">
          {thread.messages.map((m) => (
            <div key={m.id} className="rounded-[12px] border bg-card p-5">
              <div className="mb-2 flex items-center justify-between text-xs text-muted-foreground">
                <span>
                  {m.fromEmail ?? "Unknown"} → {m.toEmail ?? "Unknown"}
                </span>
                <Badge variant="outline">{m.type ?? "message"}</Badge>
              </div>
              {m.subject && <p className="mb-2 text-sm font-semibold">{m.subject}</p>}
              <pre className="whitespace-pre-wrap text-sm">{m.bodyText ?? ""}</pre>
              {m.attachments.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-2 border-t pt-2 text-xs">
                  {m.attachments.map((att) => (
                    <a
                      key={att.id}
                      href={`/api/attachments/${campaignId}/${personId}/${att.id}`}
                      className={LINK}
                    >
                      {att.filename ?? att.id}
                    </a>
                  ))}
                </div>
              )}
            </div>
          ))}

          <div className="rounded-[12px] border bg-card p-5">
            {thread.canReply ? (
              <ReplyForm campaignId={campaignId} personId={personId} />
            ) : (
              <FormAlert neutral message="You can't reply to this contact." />
            )}
          </div>
        </div>

        <aside className="flex flex-col gap-4 rounded-[12px] border bg-card p-5">
          <h2 className="text-base font-semibold">Lead profile</h2>
          <dl className="flex flex-col gap-2 text-sm">
            {thread.lead.email && (
              <div>
                <dt className="text-muted-foreground">Email</dt>
                <dd>{thread.lead.email}</dd>
              </div>
            )}
            {thread.lead.jobTitle && (
              <div>
                <dt className="text-muted-foreground">Title</dt>
                <dd>{thread.lead.jobTitle}</dd>
              </div>
            )}
            {thread.lead.companyName && (
              <div>
                <dt className="text-muted-foreground">Company</dt>
                <dd>{thread.lead.companyName}</dd>
              </div>
            )}
            {thread.lead.phone && (
              <div>
                <dt className="text-muted-foreground">Phone</dt>
                <dd>{thread.lead.phone}</dd>
              </div>
            )}
          </dl>
          <div className="border-t pt-4">
            <LeadStatusForm campaignId={campaignId} personId={personId} currentNote={thread.lead.note} />
          </div>
        </aside>
      </div>
    </>
  );
}
