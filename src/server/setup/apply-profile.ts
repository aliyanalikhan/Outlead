import "server-only";
import { getCampaign, updateCampaign } from "@/server/gateway";
import { GatewayError } from "@/server/gateway/errors";
import { OutreachError } from "@/server/outreach/service";
import { composeInstructions, profileBlock, splitInstructions } from "./instructions";
import { getProfile } from "./profile";

/** Puts the saved company profile into a campaign's instructions, so its first emails already use it. */
export async function applyProfile(accountId: string, campaignId: number) {
  const profile = await getProfile(accountId);
  const block = profileBlock(profile);
  if (!block) return;
  const current = splitInstructions((await getCampaign(accountId, campaignId)).brief.instructions);
  if (current.profileBlock === block) return;
  const composed = composeInstructions(profile, current.customInstructions);
  if (!composed.ok) {
    throw new OutreachError(
      `Your instructions and company profile are ${composed.overBy} characters over the 3,000 limit. Shorten one, then try again.`,
    );
  }
  try {
    await updateCampaign(accountId, campaignId, { instructions: composed.text });
  } catch (error) {
    if (error instanceof GatewayError) {
      throw new OutreachError(`We couldn't add your company profile to this campaign. ${error.message}`);
    }
    throw error;
  }
}
