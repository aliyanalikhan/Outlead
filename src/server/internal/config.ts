import "server-only";

export function isInternalProvider(): boolean {
  return process.env.OUTREACH_PROVIDER === "internal";
}

export const DEFAULT_MIN_SEND_GAP_MS = 12 * 60 * 1000; // 12 min between sends per mailbox
