import { handlePaddleEvent } from "@/server/billing/events";
import { paddleServer } from "@/server/billing/paddle";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Handled inside the request, not by the cron job: any non-2xx makes Paddle retry.
export async function POST(request: Request) {
  const secret = process.env.PADDLE_WEBHOOK_SECRET;
  if (!secret) {
    console.error("PADDLE_WEBHOOK_SECRET is not set");
    return new Response("Not configured", { status: 500 });
  }
  const paddle = paddleServer();
  const rawBody = await request.text(); // the signature covers the raw bytes
  let event;
  try {
    event = await paddle.webhooks.unmarshal(
      rawBody,
      secret,
      request.headers.get("paddle-signature") ?? "",
    );
  } catch {
    console.warn("Paddle webhook rejected: wrong signing secret, or this server's clock is over 5 s off");
    return new Response("Invalid signature", { status: 401 });
  }
  await handlePaddleEvent(event, rawBody); // a throw answers 500
  return Response.json({ received: true });
}
