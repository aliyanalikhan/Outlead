// Reads the real style files; never touches the database.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const css = read("src/app/globals.css");
const root = css.match(/:root\s*\{([\s\S]*?)\n\}/)?.[1] ?? "";

function token(name: string): string {
  const m = root.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})\\b`));
  if (!m) throw new Error(`token --${name} is not a 6-digit hex in :root`);
  return m[1];
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(token(a)), luminance(token(b))].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

describe("light theme", () => {
  it("sets color-scheme light and never dark", () => {
    expect(root).toMatch(/color-scheme:\s*light/);
    expect(css).not.toMatch(/color-scheme:\s*dark/);
  });

  it.each([
    ["foreground", "background"],
    ["foreground", "card"],
    ["muted-foreground", "background"],
    ["muted-foreground", "card"],
    ["primary-foreground", "primary"],
    ["primary", "background"],
    ["sidebar-foreground", "sidebar"],
    ["sidebar-accent-foreground", "sidebar-accent"],
  ])("%s on %s is at least 4.5:1", (fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it("uses the template page and card colors", () => {
    expect(token("background").toLowerCase()).toBe("#fafaf9");
    expect(token("card").toLowerCase()).toBe("#ffffff");
    expect(token("foreground").toLowerCase()).toBe("#0a0a0a");
    expect(token("border").toLowerCase()).toBe("#e4e4e1");
  });

  it("layout has no dark class and loads a mono font variable", () => {
    const layout = read("src/app/layout.tsx");
    const htmlClass = layout.match(/<html[^>]*className=\{`([^`]*)`\}/)?.[1] ?? "";
    expect(htmlClass).not.toMatch(/\bdark\b/);
    expect(layout).toMatch(/Geist_Mono\(\{[^}]*variable:\s*"--font-mono"/);
    expect(htmlClass).toContain("geistMono.variable");
  });

  it("sonner uses the light theme", () => {
    expect(read("src/components/ui/sonner.tsx")).toContain('theme="light"');
  });
});
