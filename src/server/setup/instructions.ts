import "server-only";
import { MAX_INSTRUCTIONS_LEN } from "@/lib/setup-options";

const START_MARKER = "[OUTLEAD_PROFILE_START]";
const END_MARKER = "[OUTLEAD_PROFILE_END]";

export type CompanyProfileData = {
  about: string;
  facts: string;
  avoid: string;
  meetingLink: string;
};

export function splitInstructions(raw: string | null | undefined): {
  profileBlock: string;
  customInstructions: string;
} {
  const text = raw ?? "";
  const start = text.indexOf(START_MARKER);
  const end = text.indexOf(END_MARKER);
  if (start === -1 || end === -1 || end < start) {
    return { profileBlock: "", customInstructions: text.trim() };
  }
  const profileBlock = text.slice(start, end + END_MARKER.length);
  const before = text.slice(0, start).trim();
  const after = text.slice(end + END_MARKER.length).trim();
  const customInstructions = [before, after].filter(Boolean).join("\n\n");
  return { profileBlock, customInstructions };
}

export function composeInstructions(
  profile: CompanyProfileData,
  customInstructions: string,
): { ok: true; text: string } | { ok: false; overBy: number } {
  const lines: string[] = [];
  if (profile.about.trim()) lines.push(`About: ${profile.about.trim()}`);
  if (profile.facts.trim()) lines.push(`Key facts: ${profile.facts.trim()}`);
  if (profile.avoid.trim()) lines.push(`Avoid: ${profile.avoid.trim()}`);
  if (profile.meetingLink.trim()) lines.push(`Meeting link: ${profile.meetingLink.trim()}`);

  const block = lines.length > 0 ? `${START_MARKER}\n${lines.join("\n")}\n${END_MARKER}` : "";
  const custom = customInstructions.trim();
  const text = [block, custom].filter(Boolean).join("\n\n");

  if (text.length > MAX_INSTRUCTIONS_LEN) {
    return { ok: false, overBy: text.length - MAX_INSTRUCTIONS_LEN };
  }
  return { ok: true, text };
}
