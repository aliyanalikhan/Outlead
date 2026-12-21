import {
  Ban,
  Building2,
  CalendarClock,
  ChartColumn,
  CreditCard,
  Inbox,
  LayoutDashboard,
  ListOrdered,
  Mail,
  MailCheck,
  Reply,
  Send,
  Settings,
  Target,
  Users,
  type LucideIcon,
} from "lucide-react";

export type NavGroup = "main" | "setup" | "account";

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

/** The one list behind the sidebar and the locked section pages. Order is display order. */
export const navItems: NavItem[] = [
  { slug: "overview", label: "Overview", href: "/app", icon: LayoutDashboard, group: "main" },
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
    label: "Inbox",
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
    slug: "setup-company",
    label: "Company profile",
    href: "/app/setup/company",
    icon: Building2,
    group: "setup",
    locked: true,
    emptyTitle: "Tell Outlead about your company",
    emptyBody:
      "Add the facts your agent can use when it writes emails and answers replies. Buy credits to set up your company profile.",
  },
  {
    slug: "setup-targeting",
    label: "Targeting",
    href: "/app/setup/targeting",
    icon: Target,
    group: "setup",
    locked: true,
    emptyTitle: "Choose who to reach",
    emptyBody:
      "Set the roles, regions, company sizes and offer your campaign aims at. Buy credits to set up targeting.",
  },
  {
    slug: "setup-schedule",
    label: "Schedule",
    href: "/app/setup/schedule",
    icon: CalendarClock,
    group: "setup",
    locked: true,
    emptyTitle: "Pick when emails go out",
    emptyBody: "Choose the days your campaign is allowed to send. Buy credits to set up your schedule.",
  },
  {
    slug: "setup-auto-replies",
    label: "Auto-replies",
    href: "/app/setup/auto-replies",
    icon: Reply,
    group: "setup",
    locked: true,
    emptyTitle: "Let the agent answer replies",
    emptyBody:
      "Decide whether replies are answered automatically, how long it waits, and who is copied. Buy credits to set up auto-replies.",
  },
  {
    slug: "setup-email",
    label: "Email sequence",
    href: "/app/setup/email",
    icon: ListOrdered,
    group: "setup",
    locked: true,
    emptyTitle: "Shape the emails",
    emptyBody:
      "Set the instructions, follow-ups and language your emails use, or write your own copy. Buy credits to set up your email sequence.",
  },
  { slug: "mailboxes", label: "Mailboxes", href: "/app/mailboxes", icon: Mail, group: "setup" },
  { slug: "suppression", label: "Do not contact", href: "/app/suppression", icon: Ban, group: "setup" },
  { slug: "billing", label: "Billing", href: "/app/billing", icon: CreditCard, group: "account" },
  { slug: "settings", label: "Settings", href: "/app/settings", icon: Settings, group: "account" },
];
