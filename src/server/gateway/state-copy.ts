import "server-only";

export const STATE_COPY: Record<string, string> = {
  discovery: "Finding leads for this campaign.",
  review: "Ready for your review. Approve to start sending.",
  outreach: "Sending emails within your daily budget.",
  listening: "Paused.",
  "listening:user_pause": "Paused by you.",
  "listening:budget_pause": "Paused because your daily budget is 0 or your credit ran out.",
  "listening:billing_pause": "Paused because your credit ran out.",
  "listening:lead_pool_exhausted": "Finished all leads in this campaign.",
  "listening:sending_completed": "All scheduled emails have been sent.",
  "listening:re_search_from_outreach": "Finding more leads.",
  error: "Something went wrong with this campaign.",
  archived: "Archived.",
};

export function describeState(status: string | null, reason?: string | null): string {
  if (!status) return "Unknown state.";
  if (reason && STATE_COPY[`${status}:${reason}`]) return STATE_COPY[`${status}:${reason}`];
  return STATE_COPY[status] ?? "Unknown state.";
}
