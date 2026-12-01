-- Every paid API service: provider cost + 20%, which covers the payment fee and leaves a small profit.
-- 1 provider credit = $0.01. Amounts are micro-USD per unit. email_send cost is the owner's figure.
-- To change a price, add rows with a later effective_from.
INSERT INTO price_book (action, effective_from, explee_unit_cost_micros, markup_bps, customer_unit_price_micros)
VALUES
  ('company_search',           '2026-12-01T03:00:00Z',   5000, 2000,   6000),
  ('company_search_criterion', '2026-12-01T03:00:00Z',   1000, 2000,   1200),
  ('people_search',            '2026-12-01T03:00:00Z',  10000, 2000,  12000),
  ('people_search_criterion',  '2026-12-01T03:00:00Z',   1000, 2000,   1200),
  ('company_by_domain',        '2026-12-01T03:00:00Z',   5000, 2000,   6000),
  ('person_by_domain',         '2026-12-01T03:00:00Z',  10000, 2000,  12000),
  ('email_lookup_basic',       '2026-12-01T03:00:00Z',  15000, 2000,  18000),
  ('email_lookup_premium',     '2026-12-01T03:00:00Z',  50000, 2000,  60000),
  ('phone_lookup_basic',       '2026-12-01T03:00:00Z', 150000, 2000, 180000),
  ('phone_lookup_premium',     '2026-12-01T03:00:00Z', 300000, 2000, 360000),
  ('email_send',               '2026-12-01T03:00:00Z',  40000, 2000,  48000);
