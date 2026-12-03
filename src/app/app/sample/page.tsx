import type { Metadata } from "next";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Sample" };

// The app layout draws the sample for this address, for any signed-in user.
export default async function SamplePage() {
  await requireUser();
  return null;
}
