// Pure logic; never touches the database.
import { describe, expect, it } from "vitest";
import { parseOpen } from "@/lib/open-thread";

describe("the open parameter", () => {
  it("is read only when well formed", () => {
    expect(parseOpen("101:ab_C-1")).toEqual({ campaignId: 101, personId: "ab_C-1" });
    for (const bad of [undefined, "", "101", "a:b", "101:../x", "101:a:b"]) expect(parseOpen(bad)).toBeNull();
  });
});
