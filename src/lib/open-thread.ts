/** "campaignId:personId" from the address, or null if it isn't shaped like one. */
export function parseOpen(value: string | undefined) {
  const match = /^(\d{1,12}):([A-Za-z0-9_-]{1,100})$/.exec(value ?? "");
  return match ? { campaignId: Number(match[1]), personId: match[2] } : null;
}
