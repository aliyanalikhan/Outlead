import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const sql = readFileSync("drizzle/0008_price_all_services.sql", "utf8");
const rows = [...sql.matchAll(/\('(\w+)',\s+'[^']+',\s+(\d+),\s+(\d+),\s+(\d+)\)/g)];

describe("price list", () => {
  it("never sells a service at a loss", () => {
    expect(rows).toHaveLength(11);
    for (const [, action, cost, markup, price] of rows) {
      expect(Number(price), action).toBe((Number(cost) * (10_000 + Number(markup))) / 10_000);
      // Worst case assumed: smallest top-up ($50), fee 5% of a total with 27% tax, plus $0.50.
      const kept = 1 - 0.05 * 1.27 - 0.5 / 50;
      expect(Number(price) * kept, action).toBeGreaterThan(Number(cost));
    }
  });
});
