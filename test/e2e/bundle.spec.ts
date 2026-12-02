import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

test("built client bundle and public pages contain no provider key or name", async ({ request }) => {
  const staticFiles = walk(".next/static").filter((f) => /\.(js|css|json)$/.test(f));
  expect(staticFiles.length).toBeGreaterThan(0);
  for (const file of staticFiles) {
    const content = readFileSync(file, "utf8");
    expect(content).not.toContain("canary-provider-key-e2e");
    expect(content).not.toMatch(/explee/i);
  }

  for (const route of ["/", "/pricing", "/login", "/signup"]) {
    const res = await request.get(route);
    expect(res.status()).toBe(200);
    const body = await res.text();
    expect(body).not.toContain("canary-provider-key-e2e");
    expect(body).not.toMatch(/explee/i);
  }
});
