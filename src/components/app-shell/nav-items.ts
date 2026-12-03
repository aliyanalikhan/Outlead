import {
  Building2,
  ChartColumn,
  CreditCard,
  Inbox,
  LayoutDashboard,
  MailCheck,
  Send,
  Settings,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavGroup = "main" | "account";

export type NavItem = {
  slug: string;
  label: string;
  href: string;
  icon: LucideIcon;
  group: NavGroup;
  locked?: boolean;
  emptyTitle?: string;
  emptyBody?: string;
};

/** The one list behind the top bar, the account menu and the locked section pages. */
export const navItems: NavItem[] = [
  { slug: "overview", label: "Home", href: "/app", icon: LayoutDashboard, group: "main" },
  {
    slug: "leads",
    label: "Leads",
    href: "/app/leads",
    icon: Users,
    group: "main",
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
    group: "main",
    locked: true,
    emptyTitle: "Launch AI campaigns",
    emptyBody:
      "Outlead writes and sends personal cold emails to the leads you choose. Buy credits to create your first campaign.",
  },
  {
    slug: "inbox",
    label: "Replies",
    href: "/app/inbox",
    icon: Inbox,
    group: "main",
    locked: true,
    emptyTitle: "All your replies in one place",
    emptyBody:
      "Replies from every campaign land here, with hot leads flagged for follow-up. Buy credits to start getting replies.",
  },
  {
    slug: "sent",
    label: "Sent",
    href: "/app/sent",
    icon: MailCheck,
    group: "main",
    locked: true,
    emptyTitle: "Every email your agent sends",
    emptyBody:
      "See the emails Outlead has sent for you, who they went to and where they stand. Buy credits to start sending.",
  },
  {
    slug: "analytics",
    label: "Analytics",
    href: "/app/analytics",
    icon: ChartColumn,
    group: "main",
    locked: true,
    emptyTitle: "See what's working",
    emptyBody:
      "Track emails sent, replies, hot leads and credit spend for every campaign. Buy credits to see your numbers.",
  },
  {
    slug: "setup",
    label: "Setup",
    href: "/app/setup",
    icon: Building2,
    group: "main",
    locked: true,
    emptyTitle: "Tell Outlead about your company",
    emptyBody:
      "Set your company profile, targeting, schedule, auto-replies and emails. Buy credits to set up your campaigns.",
  },
  { slug: "billing", label: "Billing", href: "/app/billing", icon: CreditCard, group: "account" },
  { slug: "settings", label: "Settings", href: "/app/settings", icon: Settings, group: "account" },
];
