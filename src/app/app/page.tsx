import { redirect } from "next/navigation";
import { requireUser } from "@/server/session";

export default async function AppPage() {
  await requireUser();
  redirect("/app/leads");
}
