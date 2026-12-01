-- Pass-through price: $0.043 per email covers the provider's $0.04 and the payment fee (about 6%).
-- The platform fee is billed outside the app.
INSERT INTO price_book (action, effective_from, explee_unit_cost_micros, markup_bps, customer_unit_price_micros)
VALUES ('email_send', '2026-12-01T01:00:00Z', 40000, 750, 43000);
