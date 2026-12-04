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

// Off until Paddle verifies the account; the owner adds credit in /app/admin meanwhile.
export const TOPUP_ENABLED: boolean = false;

export const PACKS: TopUpOption[] = [
  option(50, "pri_01m8tfr997ef45b294xnkedcej"),
  option(100, "pri_01m8tfr9m1vmj17s8czev7h0yf"),
  option(300, "pri_01m8tfr9yvn70rcj1kgjhp1crg"),
  option(500, "pri_01m8tfra9x3xtwrd5cnrrytq3t"),
  option(1000, "pri_01m8tfranfxb0f2hxx0eyha6v0"),
  option(3000, "pri_01m8tfrb0jw7amj4xwrfeegat1"),
];
