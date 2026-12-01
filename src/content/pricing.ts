// Top-up amounts. Price IDs come from the Paddle catalog (sandbox and live IDs differ).
// In Paddle each price is USD with tax added on top and no country overrides.
// creditMicros is the credit a top-up grants (micro-USD).
export interface TopUpOption {
  usd: number;
  priceId: string;
  creditMicros: number;
}

const option = (usd: number, priceId: string): TopUpOption => ({
  usd,
  priceId,
  creditMicros: usd * 1_000_000,
});

export const PACKS: TopUpOption[] = [
  option(50, "pri_01m8radqdr96vz5y06xpbvtdrm"),
  option(100, "pri_01m8radr0pxmqjjr7gs6dpj3ew"),
  option(300, "pri_01m8rd56stymnmhavhxt8ymqa6"),
  option(500, "pri_01m8rd572h8n15mz6b67s35bw6"),
  option(1000, "pri_01m8rd579mzm09061x95spge3y"),
  option(3000, "pri_01m8rd57gz71bvtafwe4v7w0xf"),
];
