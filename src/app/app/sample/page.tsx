import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireUser } from "@/server/session";

export const metadata: Metadata = { title: "Sample" };

// In development the app layout draws the sample for this address; builds have no such page.
export default async function SamplePage() {
  await requireUser();
  if (process.env.NODE_ENV !== "development") notFound();
  return null;
}
