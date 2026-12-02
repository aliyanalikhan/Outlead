import { describe, expect, it } from "vitest";
import { emailsPerDollar, estimateEmails, reviewDeadline, stageIndex } from "@/lib/review";

describe("review view helpers", () => {
  it("formats review deadline based on autoManage", () => {
    const seen = new Date("2030-01-01T12:00:00Z");
    expect(reviewDeadline(seen, false)).toBe("Nothing is sent until you approve.");
    expect(reviewDeadline(null, true)).toBe("Nothing is sent until you approve.");
    expect(reviewDeadline(seen, true)).toContain("Auto-approves at");
  });

  it("estimates emails per dollar from price book unit price", () => {
    expect(emailsPerDollar(48_000)).toBe(20);
    expect(estimateEmails(10, 20)).toBe(200);
    expect(estimateEmails(0, 20)).toBe(0);
  });

  it("maps campaign status to stage index", () => {
    expect(stageIndex("discovery")).toBe(0);
    expect(stageIndex("review")).toBe(1);
    expect(stageIndex("outreach")).toBe(2);
    expect(stageIndex("listening")).toBe(3);
  });
});
