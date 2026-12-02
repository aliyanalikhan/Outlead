import type { Metadata } from "next";
import { LockedSection } from "@/components/app-shell/locked-section";
import { navItems } from "@/components/app-shell/nav-items";

type Props = { params: Promise<{ section: string }> };

// Only real /app/<slug> routes: the setup slugs live at /app/setup/*, so they must not resolve here.
const routedItem = async ({ params }: Props) => {
  const { section } = await params;
  return navItems.find((item) => item.locked && item.slug === section && item.href === `/app/${section}`);
};

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await routedItem(props))?.label };
}

export default async function SectionPage(props: Props) {
  const item = await routedItem(props);
  // LockedSection calls notFound() for a slug with no locked item.
  return <LockedSection slug={item?.slug ?? ""} />;
}
