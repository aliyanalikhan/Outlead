import { describe, expect, it } from "vitest";
import { verifyEmailMessage } from "@/lib/email-templates";

const greeting = (name: string) =>
  verifyEmailMessage({ email: "a@example.test", name }, "https://outlead.test/verify").text;

describe("verification email greeting", () => {
  it("never repeats a name that a mail app would turn into a link", () => {
    for (const name of ["evil.com", "https://evil.com", "www.evil", "win-prize.example/x"]) {
      expect(greeting(name)).toContain("Hi there,");
    }
  });

  it("keeps ordinary names", () => {
    for (const name of ["Jane Smith", "J.R. Hart", "Zo\u00eb"]) {
      expect(greeting(name)).toContain(`Hi ${name.split(" ")[0]},`);
    }
  });
});
