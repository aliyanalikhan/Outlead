import { notFound } from "next/navigation";
import { requireUser } from "@/server/session";
import { navItems } from "./nav-items";
import { PageTitle } from "./page-title";
import { SubscribeBanner } from "./subscribe-banner";

/** The empty state for a feature that needs credit, driven by the one nav list. */
export async function LockedSection({ slug }: { slug: string }) {
  await requireUser();
  const item = navItems.find((i) => i.locked && i.slug === slug);
  if (!item) notFound();
  const Icon = item.icon;
  return (
    <>
      <PageTitle>{item.label}</PageTitle>
      <SubscribeBanner />
      <div className="mx-auto flex max-w-[400px] flex-col items-center pt-16 text-center">
        <span className="mb-4 flex size-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <Icon className="size-6" aria-hidden />
        </span>
        <h2 className="mb-2 text-base font-semibold">{item.emptyTitle}</h2>
        <p className="text-sm text-muted-foreground">{item.emptyBody}</p>
      </div>
    </>
  );
}
