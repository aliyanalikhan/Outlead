// Pure logic; never touches the database.
import { describe, expect, it } from "vitest";
import { boardColumn, parseOpen } from "@/lib/board";
import { LEAD_STATUSES } from "@/lib/setup-options";

describe("replies board", () => {
  it("places every lead status in a column", () => {
    expect(LEAD_STATUSES.map(boardColumn)).toEqual(["hot", "meeting", "meeting", "lost", "lost", "meeting"]);
    expect(boardColumn(null)).toBe("new");
    expect(boardColumn("Something else")).toBe("new");
  });

  it("reads only a well-formed open parameter", () => {
    expect(parseOpen("101:ab_C-1")).toEqual({ campaignId: 101, personId: "ab_C-1" });
    for (const bad of [undefined, "", "101", "a:b", "101:../x", "101:a:b"]) expect(parseOpen(bad)).toBeNull();
  });
});
