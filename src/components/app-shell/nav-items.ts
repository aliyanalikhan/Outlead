import { ChartColumn, CreditCard, Inbox, Send, Settings, Users, type LucideIcon } from "lucide-react";

export type NavItem = {
  slug: string;
  label: string;
  href: string;
  icon: LucideIcon;
  locked?: boolean;
  emptyTitle?: string;
  emptyBody?: string;
};

/** The one list behind the sidebar and the locked section pages. */
export const navItems: NavItem[] = [
  {
    slug: "leads",
    label: "Leads",
    href: "/app/leads",
    icon: Users,
    locked: true,
    emptyTitle: "Find your next customers",
    emptyBody:
      "Search hundreds of millions of B2B contacts and companies, find their emails, and save them into lists. Buy credits to start searching.",
  },
  {
    slug: "campaigns",
    label: "Campaigns",
    href: "/app/campaigns",
    icon: Send,
    locked: true,
    emptyTitle: "Launch AI campaigns",
    emptyBody:
      "Outlead writes and sends personal cold emails to the leads you choose. Buy credits to create your first campaign.",
  },
  {
    slug: "inbox",
    label: "Inbox",
    href: "/app/inbox",
    icon: Inbox,
    locked: true,
    emptyTitle: "All your replies in one place",
    emptyBody:
      "Replies from every campaign land here, with hot leads flagged for follow-up. Buy credits to start getting replies.",
  },
  {
    slug: "analytics",
    label: "Analytics",
    href: "/app/analytics",
    icon: ChartColumn,
    locked: true,
    emptyTitle: "See what's working",
    emptyBody:
      "Track emails sent, replies, hot leads and credit spend for every campaign. Buy credits to see your numbers.",
  },
  { slug: "billing", label: "Billing", href: "/app/billing", icon: CreditCard },
  { slug: "settings", label: "Settings", href: "/app/settings", icon: Settings },
];
