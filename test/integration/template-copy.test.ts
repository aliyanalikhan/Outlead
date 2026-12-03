import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (/\.(ts|tsx)$/.test(full)) out.push(full);
  }
  return out;
}

const DIRS = [
  "src/app/(marketing)",
  "src/app/(auth)",
  "src/components/marketing",
  "src/components/auth",
  "src/components/app-shell",
  "src/components/legal",
  "src/components/billing",
];

// The design template's offers and prices, and the provider's name.
const BANNED = [
  /\bfree credits?\b/i,
  /\bfour cents\b/i,
  /\bfinding leads is free\b/i,
  /\bper email\b/i,
  /\beach email\b/i,
  /\$\s?\d/,
  /explee/i,
];

describe("template copy guard", () => {
  it("contains no promotional template wording, price or provider name in public and shell files", () => {
    const found: string[] = [];
    for (const file of DIRS.flatMap(walk)) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          if (BANNED.some((pattern) => pattern.test(line))) found.push(`${file}:${i + 1}: ${line.trim()}`);
        });
    }
    expect(found).toEqual([]);
  });
});
