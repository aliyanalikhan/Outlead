-- Pay as you go: $0.08 per email sent, against a provider cost of $0.04 (markup 100%).
-- To change the price, add a row with a later effective_from; never edit old rows.
INSERT INTO price_book (action, effective_from, explee_unit_cost_micros, markup_bps, customer_unit_price_micros)
VALUES ('email_send', '2026-12-01T00:00:00Z', 40000, 10000, 80000);
