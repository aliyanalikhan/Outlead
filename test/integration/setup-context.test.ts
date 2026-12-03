import { describe, expect, it } from "vitest";
import { pickCampaign } from "@/server/setup/pick-campaign";

const campaigns = [
  { id: 1, status: "archived" },
  { id: 2, status: "review" },
  { id: 3, status: "outreach" },
];

describe("pickCampaign", () => {
  it("takes the requested live campaign, otherwise the first live one", () => {
    expect(pickCampaign(campaigns, "3")).toBe(3);
    // Archived, unknown (another account's) and malformed ids all fall back.
    for (const requested of [undefined, "1", "999", "3abc", "-3", "3.0"]) {
      expect(pickCampaign(campaigns, requested)).toBe(2);
    }
    expect(pickCampaign([campaigns[0]], "1")).toBeNull();
    expect(pickCampaign([], undefined)).toBeNull();
  });
});
