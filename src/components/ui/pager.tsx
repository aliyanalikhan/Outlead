import Link from "next/link";
import { LINK } from "@/components/auth/auth-ui";

/** Previous and next links for an offset-paged list. */
export function Pager({
  offset,
  limit,
  hasMore,
  href,
}: {
  offset: number;
  limit: number;
  hasMore: boolean;
  href: (offset: number) => string;
}) {
  if (offset === 0 && !hasMore) return null;
  return (
    <nav aria-label="Pages" className="mt-4 flex gap-4 text-sm">
      {offset > 0 && (
        <Link href={href(Math.max(0, offset - limit))} className={LINK}>
          Previous
        </Link>
      )}
      {hasMore && (
        <Link href={href(offset + limit)} className={LINK}>
          Next
        </Link>
      )}
    </nav>
  );
}
