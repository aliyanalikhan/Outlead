import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

const digest = (value: string) => createHash("sha256").update(value).digest();

/** Constant-time string comparison that does not leak the length. */
export const safeEqual = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));
