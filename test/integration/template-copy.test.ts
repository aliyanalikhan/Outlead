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

describe("template copy guard", () => {
  it("contains no promotional template wording or provider name in marketing, auth, or shell", () => {
    const dirs = [
      "src/app/(marketing)",
      "src/app/(auth)",
      "src/components/marketing",
      "src/components/auth",
      "src/components/app-shell",
    ];
    for (const dir of dirs) {
      for (const file of walk(dir)) {
        const content = readFileSync(file, "utf8");
        expect(content).not.toMatch(/free credit/i);
        expect(content).not.toMatch(/explee/i);
      }
    }
  });
});
