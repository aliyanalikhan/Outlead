import Link from "next/link";
import { ThreadView } from "@/components/inbox/thread-view";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { cn } from "@/lib/utils";
import { formatWhen } from "@/lib/format";
import type { getThread } from "@/server/gateway";

export type ConversationItem = {
  key: string;
  /** "campaignId:personId", or null for someone who can no longer be opened. */
  open: string | null;
  name: string;
  snippet: string | null;
  at: string | null;
  marked: boolean;
};

/** The list on the left and the opened conversation beside it. */
export function Conversations({
  title,
  count,
  filters,
  items,
  problem,
  empty,
  footer,
  open,
  thread,
  base,
}: {
  title: string;
  count?: number;
  filters?: React.ReactNode;
  items: ConversationItem[];
  problem?: string;
  empty: string;
  footer?: React.ReactNode;
  open: { campaignId: number; personId: string } | null;
  thread: Awaited<ReturnType<typeof getThread>> | null;
  /** Address of the page with nothing opened; always carries a query. */
  base: string;
}) {
  const current = open ? `${open.campaignId}:${open.personId}` : null;
  return (
    <div className="grid min-h-[560px] overflow-hidden rounded-[10px] border bg-card lg:grid-cols-[300px_minmax(0,1fr)]">
      <div className={cn("min-w-0 flex-col border-b lg:flex lg:border-r lg:border-b-0", open ? "hidden" : "flex")}>
        <div className="flex flex-col gap-2 border-b p-3">
          <div className="flex items-center justify-between gap-2">
            <h1 className="text-[15px] font-semibold">{title}</h1>
            {count !== undefined && <span className="font-mono text-[11px] text-muted-foreground">{count}</span>}
          </div>
          {filters}
        </div>
        {problem ? (
          <div className="p-3">
            <FormAlert neutral message={problem} />
          </div>
        ) : items.length === 0 ? (
          <p className="px-6 py-14 text-center text-muted-foreground">{empty}</p>
        ) : (
          <ul className="divide-y">
            {items.map((item) => {
              const body = (
                <>
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2 font-medium">
                      <span className={cn("size-1.5 shrink-0 rounded-full", item.marked && "bg-[#0a7f53]")} aria-hidden />
                      <span className="truncate">{item.name}</span>
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{formatWhen(item.at)}</span>
                  </span>
                  {item.snippet && <span className="mt-1 block truncate pl-3.5 text-[12.5px] text-muted-foreground">{item.snippet}</span>}
                </>
              );
              const active = item.open !== null && item.open === current;
              return (
                <li key={item.key}>
                  {item.open ? (
                    <Link
                      href={`${base}&open=${item.open}`}
                      scroll={false}
                      aria-current={active ? "true" : undefined}
                      className={cn("block px-3.5 py-3 hover:bg-background", active && "bg-background shadow-[inset_2px_0_0_var(--foreground)]")}
                    >
                      {body}
                    </Link>
                  ) : (
                    <div className="px-3.5 py-3 text-muted-foreground">{body}</div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {footer && <div className="px-3.5 pb-3">{footer}</div>}
      </div>
      <div className={cn("min-w-0 p-4 lg:block lg:p-[22px]", open ? "block" : "hidden")}>
        {open ? (
          <>
            <p className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[15px] font-semibold break-words">{thread?.lead.name ?? thread?.lead.email ?? "Conversation"}</span>
              <Link href={base} scroll={false} className={LINK}>
                Close
              </Link>
            </p>
            {thread ? (
              // Keyed, so a half-written reply never follows you to another lead.
              <ThreadView key={current} campaignId={open.campaignId} personId={open.personId} thread={thread} />
            ) : (
              <FormAlert message="We couldn't load this conversation. Please refresh in a moment." />
            )}
          </>
        ) : (
          <p className="grid h-full place-items-center text-muted-foreground">No conversation selected</p>
        )}
      </div>
    </div>
  );
}
