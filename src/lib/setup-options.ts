// Limits and choices shared by the server and the setup forms. The provider's limits are copied here.
export const INSTRUCTIONS_LIMIT = 3000;
export const PROFILE_BLOCK_LIMIT = 1500;
export const PROFILE_LIMITS = { about: 600, facts: 800, avoid: 300, meetingUrl: 300 } as const;

export const TARGETING_TEXT_LIMITS = {
  offer: 2000,
  customerProblem: 2000,
  targetRole: 2000,
  targetGeography: 4000,
  targetCompanySize: 2000,
} as const;
export const TARGETING_LIST_LIMITS = { positiveCriteria: 20, negativeCriteria: 20, exampleClients: 50 } as const;
export const LIST_ITEM_LIMIT = 200;

export const REAIM_WARNING =
  "Changing targeting restarts the lead search about five minutes after your last change. Leads not yet contacted are dropped, and the campaign goes back to review before anything more is sent.";

export const DAYS = [
  { value: "mon", label: "Monday" },
  { value: "tue", label: "Tuesday" },
  { value: "wed", label: "Wednesday" },
  { value: "thu", label: "Thursday" },
  { value: "fri", label: "Friday" },
  { value: "sat", label: "Saturday" },
  { value: "sun", label: "Sunday" },
] as const;

const LANGUAGE_NAMES = {
  auto: "Automatic (by lead)",
  "en-US": "English (US)",
  "en-GB": "English (UK)",
  de: "German",
  fr: "French",
  es: "Spanish",
  it: "Italian",
  ja: "Japanese",
  pt: "Portuguese",
  zh: "Chinese",
  ko: "Korean",
  nl: "Dutch",
  id: "Indonesian",
  tr: "Turkish",
  pl: "Polish",
  ar: "Arabic",
  vi: "Vietnamese",
  th: "Thai",
  ru: "Russian",
  sv: "Swedish",
  he: "Hebrew",
  hi: "Hindi",
  da: "Danish",
  cs: "Czech",
  ro: "Romanian",
  fi: "Finnish",
  hu: "Hungarian",
  no: "Norwegian",
  uk: "Ukrainian",
  el: "Greek",
  sr: "Serbian",
  hr: "Croatian",
};
export const LANGUAGES = Object.entries(LANGUAGE_NAMES).map(([value, label]) => ({ value, label }));

export const AUTO_REPLY_DELAYS = [
  { value: 0, label: "Immediately" },
  { value: 30, label: "30 minutes" },
  { value: 60, label: "1 hour" },
  { value: 120, label: "2 hours" },
  { value: 240, label: "4 hours" },
  { value: 480, label: "8 hours" },
  { value: 1440, label: "24 hours" },
] as const;
export const MAX_CC = 20;

export const LEAD_STATUSES = ["Hot", "Demo", "Won", "Lost", "Unqualified", "Call booked"] as const;
export const NOTE_LIMIT = 2000;

export const MY_COPY_LIMITS = { subject: 300, body: 3000 } as const;
export const MY_COPY_VARIABLES = [
  "first_name",
  "company",
  "job_title",
  "company_city",
  "sender_first_name",
  "sender_name",
  "sender_company",
] as const;

/** Tokens in double braces that are not a known variable. `name|fallback` and `ai: …` lines are allowed. */
export function findUnknownVariables(text: string): string[] {
  const unknown = new Set<string>();
  for (const [token, inner] of text.matchAll(/\{\{([^{}]*)\}\}/g)) {
    const name = inner.split("|")[0].trim();
    if (!name.startsWith("ai:") && !(MY_COPY_VARIABLES as readonly string[]).includes(name)) unknown.add(token);
  }
  return [...unknown];
}

/** A textarea turned into a trimmed list without empties or repeats. Limits are checked by the caller's schema. */
export function splitLines(text: string, separator: RegExp = /\r?\n/): string[] {
  return [...new Set(text.split(separator).map((s) => s.trim()).filter(Boolean))];
}
