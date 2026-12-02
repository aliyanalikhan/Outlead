import { describe, expect, it } from "vitest";
import { composeInstructions, splitInstructions } from "@/server/setup/instructions";
import { hasTargetingChanged } from "@/server/setup/targeting";

describe("setup instructions and targeting", () => {
  it("folds company profile between markers and preserves custom instructions", () => {
    const profile = { about: "We build widgets.", facts: "SOC2.", avoid: "Jargon.", meetingLink: "https://cal.com/x" };
    const composed = composeInstructions(profile, "Keep it under 80 words.");
    expect(composed.ok).toBe(true);
    if (!composed.ok) return;

    const split = splitInstructions(composed.text);
    expect(split.customInstructions).toBe("Keep it under 80 words.");
    expect(split.profileBlock).toContain("We build widgets.");

    const updated = composeInstructions({ ...profile, about: "New about." }, split.customInstructions);
    expect(updated.ok).toBe(true);
    if (!updated.ok) return;
    expect(updated.text).toContain("New about.");
    expect(updated.text).toContain("Keep it under 80 words.");
  });

  it("refuses instructions over 3,000 characters with exact overBy count", () => {
    const res = composeInstructions({ about: "", facts: "", avoid: "", meetingLink: "" }, "a".repeat(3012));
    expect(res).toEqual({ ok: false, overBy: 12 });
  });

  it("detects targeting changes across the eight targeting fields", () => {
    const base = { offer: "Widgets", positiveCriteria: ["b2b"], negativeCriteria: [] };
    expect(hasTargetingChanged(base, { offer: "Widgets", positiveCriteria: ["b2b"], negativeCriteria: [] })).toBe(false);
    expect(hasTargetingChanged(base, { offer: "Gadgets", positiveCriteria: ["b2b"], negativeCriteria: [] })).toBe(true);
    expect(hasTargetingChanged(base, { offer: "Widgets", positiveCriteria: ["b2b", "saas"], negativeCriteria: [] })).toBe(
      true,
    );
  });
});
