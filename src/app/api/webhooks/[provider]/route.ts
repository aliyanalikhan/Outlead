import { webhookProviders } from "@/server/webhooks/providers";
import { storeWebhookEvent } from "@/server/webhooks/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const { provider } = await params;
  const adapter = webhookProviders().get(provider);
  if (!adapter) return new Response("Not found", { status: 404 });
  const raw = await req.text(); // the signature covers the raw bytes
  const verified = adapter.verify(raw, req.headers);
  if (!verified) return new Response("Invalid signature", { status: 401 });
  const isNew = await storeWebhookEvent(provider, verified.eventId, raw);
  // 200 for duplicates too, so the sender stops retrying.
  return Response.json({ received: true, duplicate: !isNew });
}
