import "server-only";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/session";

export async function requireOwner() {
  const user = await requireUser();
  const ownerEmail = process.env.OWNER_EMAIL;
  if (!ownerEmail || user.email.toLowerCase() !== ownerEmail.toLowerCase()) {
    notFound();
  }
  return user;
}
