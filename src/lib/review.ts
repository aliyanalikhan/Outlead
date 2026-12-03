// Pure view helpers for the review screens. Client-safe: no server imports.
export const AUTO_APPROVE_HOURS = 12;

export function reviewDeadline(firstSeenAt: Date | null, autoManage: boolean): string {
  if (!autoManage || !firstSeenAt) return "Nothing is sent until you approve.";
  const deadline = new Date(firstSeenAt.getTime() + AUTO_APPROVE_HOURS * 60 * 60 * 1000);
  const at = deadline.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
  });
  return `This campaign is approved automatically at ${at} UTC unless you pause it first.`;
}

export const emailsPerDollar = (customerUnitPriceMicros: number) =>
  customerUnitPriceMicros > 0 ? 1_000_000 / customerUnitPriceMicros : 0;

export function estimateEmails(dollars: number, perDollar: number): number {
  return dollars > 0 && perDollar > 0 ? Math.floor(dollars * perDollar) : 0;
}

export const estimateSentence = (dollars: number, perDollar: number) =>
  `About ${estimateEmails(dollars, perDollar).toLocaleString("en-US")} emails a day. The real number depends on the leads available and your sending schedule.`;

export const REVIEW_STEPS = ["Analyse", "Find leads", "Review", "Sending"] as const;

/** The current step of REVIEW_STEPS, or -1 when the campaign is not on that path. */
export function stageIndex(status: string | null): number {
  if (status === "discovery") return 1;
  if (status === "review") return 2;
  if (status === "outreach" || status === "listening") return 3;
  return -1;
}

export const STATUS_LABEL: Record<string, string> = {
  discovery: "Find leads",
  review: "Ready for review",
  outreach: "Sending",
  listening: "Paused",
  error: "Needs attention",
  archived: "Archived",
};
export const statusLabel = (status: string | null) => STATUS_LABEL[status ?? ""] ?? "Unknown";
