import Link from "next/link";
import { BOARD_COLUMNS, boardColumn } from "@/lib/board";
import { formatWhen } from "@/lib/format";

type Contact = {
  personId: string | null;
  campaignId: number | null;
  name: string | null;
  email: string | null;
  latestSubject: string | null;
  latestReplyAt: string | null;
  needsReply: boolean;
  leadStatus: string | null;
  erased: boolean;
};

export function ReplyBoard({
  contacts,
  campaignNames,
  href,
}: {
  contacts: Contact[];
  campaignNames: Map<number, string>;
  href: (open: string) => string;
}) {
  return (
    <div className="grid gap-3.5 overflow-x-auto pb-1.5 md:grid-cols-[repeat(4,minmax(240px,1fr))]">
      {BOARD_COLUMNS.map((column) => {
        const cards = contacts.filter((c) => boardColumn(c.leadStatus) === column.key);
        return (
          <section key={column.key} aria-label={column.title} className="min-w-0 rounded-xl bg-secondary p-2.5 md:min-h-[420px]">
            <div className="flex items-center justify-between gap-2 px-1.5 pt-1 pb-2.5">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                <span className={`size-[7px] rounded-full ${column.dot}`} aria-hidden />
                {column.title}
              </h2>
              <span className="font-mono text-xs text-muted-foreground">{cards.length}</span>
            </div>
            <ul className="flex flex-col gap-2">
              {cards.map((c, i) => {
                const gone = c.erased || !c.personId || !c.campaignId;
                const body = (
                  <>
                    <span className="flex justify-between gap-2">
                      <span className="min-w-0 text-sm font-semibold break-words">
                        {gone ? "Removed at the contact's request" : (c.name ?? c.email ?? "Contact")}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{formatWhen(c.latestReplyAt)}</span>
                    </span>
                    {c.latestSubject && <span className="mt-2 block text-[13px] leading-snug break-words">{c.latestSubject}</span>}
                    <span className="mt-2.5 block font-mono text-[11px] break-words text-muted-foreground">
                      {[c.campaignId && campaignNames.get(c.campaignId), c.needsReply && "needs reply"].filter(Boolean).join(" · ")}
                    </span>
                  </>
                );
                return (
                  <li key={`${c.campaignId}:${c.personId}:${i}`}>
                    {gone ? (
                      <div className="rounded-[9px] bg-card p-3">{body}</div>
                    ) : (
                      <Link
                        href={href(`${c.campaignId}:${c.personId}`)}
                        scroll={false}
                        className="block rounded-[9px] border border-transparent bg-card p-3 hover:border-foreground"
                      >
                        {body}
                      </Link>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
    </div>
  );
}
