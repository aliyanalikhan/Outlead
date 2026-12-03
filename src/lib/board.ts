export const BOARD_COLUMNS = [
  { key: "new", title: "New reply", dot: "bg-[#9a9a9a]" },
  { key: "hot", title: "Hot", dot: "bg-[#0a7f53]" },
  { key: "meeting", title: "Meeting booked", dot: "bg-[#0a0a0a]" },
  { key: "lost", title: "Not interested", dot: "bg-[#d4d4d0]" },
] as const;

export type BoardColumn = (typeof BOARD_COLUMNS)[number]["key"];

const BY_STATUS: Record<string, BoardColumn> = {
  Hot: "hot",
  Demo: "meeting",
  Won: "meeting",
  "Call booked": "meeting",
  Lost: "lost",
  Unqualified: "lost",
};

/** The column of a lead, from the status the customer set. Anything else is still a new reply. */
export const boardColumn = (leadStatus: string | null): BoardColumn => BY_STATUS[leadStatus ?? ""] ?? "new";

/** "campaignId:personId" from the address, or null if it isn't shaped like one. */
export function parseOpen(value: string | undefined) {
  const match = /^(\d{1,12}):([A-Za-z0-9_-]{1,100})$/.exec(value ?? "");
  return match ? { campaignId: Number(match[1]), personId: match[2] } : null;
}
