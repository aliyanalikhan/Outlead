import { ensureAccount } from "@/db/ensure-account";
import { getAttachment } from "@/server/gateway";
import { NotFound } from "@/server/gateway/errors";
import { requireUser } from "@/server/session";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ campaignId: string; personId: string; attachmentId: string }> },
) {
  const { campaignId, personId, attachmentId } = await params;
  const user = await requireUser();
  const accountId = await ensureAccount(user.id);
  try {
    const att = await getAttachment(accountId, Number(campaignId), personId, attachmentId);
    return Response.json(att);
  } catch (error) {
    if (error instanceof NotFound) return new Response("Not found", { status: 404 });
    return new Response("Error", { status: 500 });
  }
}
