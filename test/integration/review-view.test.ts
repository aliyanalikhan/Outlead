import { describe, expect, it } from "vitest";
import { emailsPerDollar, estimateEmails, reviewDeadline, stageIndex, STATUS_LABEL } from "@/lib/review";

describe("review view helpers", () => {
  it("has a deadline only when auto-manage is on", () => {
    const seen = new Date("2030-01-01T10:00:00Z");
    expect(reviewDeadline(seen, false)).toBe("Nothing is sent until you approve.");
    expect(reviewDeadline(null, true)).toBe("Nothing is sent until you approve.");
    expect(reviewDeadline(seen, true)).toContain("Jan 1, 10:00 PM UTC");
  });

  it("estimates emails from the customer's price per email", () => {
    const perDollar = emailsPerDollar(48_000);
    expect(perDollar).toBeCloseTo(20.83, 2);
    expect(estimateEmails(10, perDollar)).toBe(208);
    for (const bad of [0, -5, Number.NaN]) expect(estimateEmails(bad, perDollar)).toBe(0);
    expect(emailsPerDollar(0)).toBe(0);
  });

  it("maps every status to a stage and a label", () => {
    const statuses = ["discovery", "review", "outreach", "listening", "error", "archived"];
    expect(statuses.map(stageIndex)).toEqual([1, 2, 3, 3, -1, -1]);
    expect(Object.keys(STATUS_LABEL).sort()).toEqual([...statuses].sort());
  });
});
