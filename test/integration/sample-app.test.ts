// Pure render; never touches the database.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SampleApp } from "@/components/sample/sample-app";

const VIEWS = [
  { view: "overview" },
  { view: "campaign", tab: "leads" },
  { view: "conv", box: "inbox" },
  { view: "conv", box: "sent" },
  ...["docs", "targeting", "schedule", "auto"].map((page) => ({ view: "settings", page })),
];

describe("the sample screens", () => {
  it("render, say they are a sample, and carry no offer or outside address", () => {
    for (const initial of VIEWS) {
      const html = renderToStaticMarkup(createElement(SampleApp, { initial, credit: "$0.00", userMenu: null }));
      expect(html).toContain("Sample data.");
      expect(html).not.toMatch(/explee|free credit|\$30\b|[a-z]\.(com|org|co|events)\b(?<!designkhan\.com)/i);
    }
  });
});
