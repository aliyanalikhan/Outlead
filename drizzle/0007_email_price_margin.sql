-- $0.045 per email: above the provider's $0.04 plus the payment fee, with a small buffer for
-- currency conversion. Never lower this without redoing that sum.
INSERT INTO price_book (action, effective_from, explee_unit_cost_micros, markup_bps, customer_unit_price_micros)
VALUES ('email_send', '2026-12-01T02:00:00Z', 40000, 1250, 45000);
