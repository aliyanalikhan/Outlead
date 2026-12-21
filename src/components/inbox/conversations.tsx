import Link from "next/link";
import { Fragment } from "react";
import { FormAlert, LINK } from "@/components/auth/auth-ui";
import { cn } from "@/lib/utils";
import { formatWhen } from "@/lib/format";

export type ConversationItem = {
  key: string;
  /** Id of the conversation, or null for someone who can no longer be opened. */
  open: string | null;
  name: string;
  snippet: string | null;
  at: string | null;
  marked: boolean;
  /** Says what the dot means, for screen readers. */
  markedLabel?: string;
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
  threadTitle,
  thread,
  base,
}: {
  title: string;
  count?: number;
  filters?: React.ReactNode;
  items: ConversationItem[];
  problem?: string;
  empty: React.ReactNode;
  footer?: React.ReactNode;
  open: string | null;
  threadTitle: string;
  /** A ThreadLayout, which fills this grid; null when the conversation could not be loaded. */
  thread: React.ReactNode | null;
  /** Address of the page with nothing opened; always carries a query. */
  base: string;
}) {
  return (
    <div className="grid min-h-[560px] overflow-hidden rounded-[10px] border bg-card lg:min-h-[max(560px,calc(100dvh-144px))] lg:grid-cols-[300px_minmax(0,1fr)]">
      <div className={cn("min-w-0 flex-col lg:flex lg:border-r lg:border-[#eeeeec]", open ? "hidden" : "flex")}>
        <div className="flex flex-col gap-2 border-b border-[#eeeeec] p-3">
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
          <div className="px-6 py-14 text-center text-muted-foreground">{empty}</div>
        ) : (
          <ul>
            {items.map((item) => {
              const body = (
                <>
                  <span className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2 font-medium">
                      <span className={cn("size-1.5 shrink-0 rounded-full", item.marked && "bg-[#0a7f53]")} aria-hidden />
                      <span className="truncate">{item.name}</span>
                      {item.marked && item.markedLabel && <span className="sr-only">{item.markedLabel}</span>}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] text-muted-foreground">{formatWhen(item.at)}</span>
                  </span>
                  {item.snippet && (
                    <span className="mt-[3px] block truncate pl-3.5 text-[12.5px] text-muted-foreground">{item.snippet}</span>
                  )}
                </>
              );
              const active = item.open !== null && item.open === open;
              return (
                <li key={item.key} className="border-b border-[#f3f3f1]">
                  {item.open ? (
                    <Link
                      href={`${base}&open=${item.open}`}
                      scroll={false}
                      aria-current={active ? "true" : undefined}
                      className={cn(
                        "block px-3.5 py-3 hover:bg-[#fbfbfa]",
                        active && "bg-[#fbfbfa] shadow-[inset_2px_0_0_var(--foreground)]",
                      )}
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
      <div
        className={cn(
          "min-w-0 flex-col lg:grid lg:grid-cols-[minmax(0,1fr)_250px] lg:grid-rows-[auto_1fr]",
          open ? "flex" : "hidden",
        )}
      >
        {open ? (
          <>
            <div className="flex items-center justify-between gap-2 border-b border-[#eeeeec] px-[22px] py-3.5 lg:col-start-1">
              <span className="min-w-0 text-[15px] leading-[1.2] font-semibold break-words">{threadTitle}</span>
              <Link href={base} scroll={false} className={`lg:hidden ${LINK}`}>
                Close
              </Link>
            </div>
            {thread ? (
              // Keyed, so a half-written reply never follows you to another lead.
              <Fragment key={open}>{thread}</Fragment>
            ) : (
              <div className="p-[22px] lg:col-start-1">
                <FormAlert message="We couldn't load this conversation. Please refresh in a moment." />
              </div>
            )}
          </>
        ) : (
          <>
            <p className="grid place-items-center p-6 text-muted-foreground lg:col-start-1 lg:row-span-2">
              No conversation selected
            </p>
            {/* The design keeps the lead column in place while nothing is open. */}
            <div aria-hidden className="border-l border-[#eeeeec] bg-[#fbfbfa] lg:col-start-2 lg:row-span-2 lg:row-start-1" />
          </>
        )}
      </div>
    </div>
  );
}
