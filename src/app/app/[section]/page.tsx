import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { navItems } from "@/components/app-shell/nav-items";
import { PageTitle } from "@/components/app-shell/page-title";
import { SubscribeBanner } from "@/components/app-shell/subscribe-banner";
import { requireUser } from "@/server/session";

type Props = { params: Promise<{ section: string }> };

const lockedItem = async ({ params }: Props) => {
  const { section } = await params;
  return navItems.find((item) => item.locked && item.slug === section);
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await lockedItem(props))?.label };
}

export default async function SectionPage(props: Props) {
  await requireUser();
  const item = await lockedItem(props);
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
