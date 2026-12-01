import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/** Checks "t=<unix>,v1=<hex>": HMAC-SHA256 over "<t>.<raw body>", with a timestamp tolerance. */
export function verifyTimestampedHmac(
  header: string | null,
  raw: string,
  secret: string,
  toleranceSec = 300,
) {
  if (!header) return false;
  const parts = Object.fromEntries(
    header.split(",").map((part) => {
      const i = part.indexOf("=");
      return [part.slice(0, i), part.slice(i + 1)];
    }),
  );
  const t = Number(parts.t);
  if (!parts.t || !Number.isFinite(t) || Math.abs(Date.now() / 1000 - t) > toleranceSec) return false;
  const expected = createHmac("sha256", secret).update(`${parts.t}.${raw}`).digest();
  const given = Buffer.from(parts.v1 ?? "", "hex");
  return given.length === expected.length && timingSafeEqual(given, expected);
}
