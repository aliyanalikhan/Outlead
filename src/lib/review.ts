export function reviewDeadline(firstSeenAt: Date | null, autoManage: boolean): string {
  if (!autoManage || !firstSeenAt) return "Nothing is sent until you approve.";
  const deadline = new Date(firstSeenAt.getTime() + 12 * 60 * 60 * 1000);
  return `Auto-approves at ${deadline.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  })} unless you approve or pause first.`;
}

export function emailsPerDollar(customerUnitPriceMicros: number): number {
  if (customerUnitPriceMicros <= 0) return 0;
  return Math.floor(1_000_000 / customerUnitPriceMicros);
}

export function estimateEmails(dollars: number, perDollar: number): number {
  if (dollars <= 0 || perDollar <= 0) return 0;
  return Math.floor(dollars * perDollar);
}

export function stageIndex(status: string | null): number {
  switch (status) {
    case "discovery":
      return 0;
    case "review":
      return 1;
    case "outreach":
      return 2;
    case "listening":
    case "archived":
      return 3;
    default:
      return 0;
  }
}
