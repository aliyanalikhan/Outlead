/** The requested campaign when it is one of the account's live ones, otherwise the first live one. */
export function pickCampaign(
  campaigns: { id: number; status: string | null }[],
  requested: string | undefined,
): number | null {
  const live = campaigns.filter((c) => c.status !== "archived");
  const wanted = /^\d{1,10}$/.test(requested ?? "") ? Number(requested) : 0;
  return (live.find((c) => c.id === wanted) ?? live[0])?.id ?? null;
}
