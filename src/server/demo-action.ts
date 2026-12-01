"use server";

// Every export of this file is a public endpoint, so it exports exactly one function.
import { headers } from "next/headers";
import { processDemoRequest, type DemoState } from "./demo";

export async function submitDemoRequest(_prev: DemoState, formData: FormData): Promise<DemoState> {
  // Vercel overwrites x-forwarded-for, so visitors cannot choose their own address there.
  const forwarded = (await headers()).get("x-forwarded-for");
  const ip = forwarded?.split(",")[0].trim().slice(0, 64) || "unknown";
  return processDemoRequest(formData, ip);
}
