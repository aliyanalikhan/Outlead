import "server-only";

type StateCopy = { label: string; detail: string };

const CREDIT: StateCopy = { label: "Credit needed", detail: "Top up your credit to send." };

/** The only source of status text for customers, keyed by the provider's state code. */
export const STATE_COPY: Record<string, StateCopy> = {
  sending: { label: "Sending", detail: "Emails are going out within your daily budget." },
  scheduled: { label: "Scheduled", detail: "Emails are queued for the next sending time." },
  preparing: { label: "Preparing", detail: "The next emails are being prepared." },
  searching: { label: "Finding leads", detail: "The lead search is running. Nothing is sent during the search." },
  daily_budget_reached: { label: "Daily budget reached", detail: "Sending continues tomorrow." },
  not_started: { label: "Not started", detail: "Start the lead search when you're ready." },
  paused: { label: "Paused", detail: "Nothing is being sent." },
  awaiting_review: { label: "Waiting for your review", detail: "Nothing is sent until you approve." },
  launch_failed: { label: "Couldn't start", detail: "Try again, or contact support." },
  no_matches: { label: "No matching leads", detail: "Widen your targeting to find more people." },
  leads_exhausted: { label: "All leads contacted", detail: "Change your targeting to find new people." },
  monthly_cap_reached: { label: "Monthly limit reached", detail: "Contact support to raise the limit." },
  archived: { label: "Archived", detail: "" },
  zero_budget: { label: "No daily budget set", detail: "Set a daily budget to continue." },
  no_payment_method: CREDIT,
  balance_empty: CREDIT,
  payment_failed: CREDIT,
  blocked_by_moderation: { label: "On hold", detail: "This campaign is on hold. Contact support." },
  idle: { label: "Idle", detail: "Nothing is queued right now." },
};

export function describeState(state: string | null): StateCopy {
  if (state && Object.hasOwn(STATE_COPY, state)) return STATE_COPY[state];
  return { label: "Status unavailable", detail: "" };
}
