import "server-only";
import { verifyTimestampedHmac } from "./hmac";

export type WebhookAdapter = {
  verify(raw: string, headers: Headers): { eventId: string } | null;
};

/** Production never sets WEBHOOK_TEST_SECRET, so no provider exists there yet. */
export function webhookProviders(): Map<string, WebhookAdapter> {
  const providers = new Map<string, WebhookAdapter>();
  const testSecret = process.env.WEBHOOK_TEST_SECRET;
  if (testSecret) {
    providers.set("test", {
      verify(raw, headers) {
        if (!verifyTimestampedHmac(headers.get("x-outlead-signature"), raw, testSecret)) return null;
        try {
          const id: unknown = JSON.parse(raw)?.id;
          return typeof id === "string" && id ? { eventId: id } : null;
        } catch {
          return null;
        }
      },
    });
  }
  return providers;
}
