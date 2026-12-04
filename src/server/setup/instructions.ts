import { INSTRUCTIONS_LIMIT, PROFILE_LIMITS } from "@/lib/setup-options";

const START = "[Company facts]";
const END = "[End company facts]";

export type CompanyProfileData = { about: string; facts: string; avoid: string; meetingLink: string };

/** The stored profile as the marked block that goes in front of the instructions, or "" when empty. */
export function profileBlock(profile: CompanyProfileData): string {
  const lines = (
    [
      ["About", profile.about],
      ["Facts", profile.facts],
      ["Avoid", profile.avoid],
      ["Meeting link", profile.meetingLink],
    ] as const
  )
    .filter(([, value]) => value.trim())
    .map(([label, value]) => `${label}: ${value.trim()}`);
  return lines.length ? [START, ...lines, END].join("\n") : "";
}

/** A first company profile from what the website analysis wrote into a campaign. */
export function suggestProfile(d: { offer: string | null; customerProblem: string | null }): CompanyProfileData {
  const clip = (text: string, max: number) => text.slice(0, max).trim();
  return {
    about: clip(d.offer ?? "", PROFILE_LIMITS.about),
    facts: clip(d.customerProblem ? `Problem we solve: ${d.customerProblem}` : "", PROFILE_LIMITS.facts),
    avoid: "",
    meetingLink: "",
  };
}

export function splitInstructions(raw: string | null | undefined) {
  const text = raw ?? "";
  const start = text.indexOf(START);
  const end = text.indexOf(END);
  if (start === -1 || end < start) return { profileBlock: "", customInstructions: text.trim() };
  const customInstructions = [text.slice(0, start), text.slice(end + END.length)]
    .map((part) => part.trim())
    .filter(Boolean)
    .join("\n\n");
  return { profileBlock: text.slice(start, end + END.length), customInstructions };
}

export function composeInstructions(
  profile: CompanyProfileData,
  customInstructions: string,
): { ok: true; text: string } | { ok: false; overBy: number } {
  const text = [profileBlock(profile), customInstructions.trim()].filter(Boolean).join("\n\n");
  if (text.length > INSTRUCTIONS_LIMIT) return { ok: false, overBy: text.length - INSTRUCTIONS_LIMIT };
  return { ok: true, text };
}
