const WHEN = new Intl.DateTimeFormat("en-US", {
  month: "short",
  day: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
  timeZone: "UTC",
});

/** A provider timestamp as "Jan 5, 14:30 UTC", or a dash when there is none. */
export function formatWhen(value: string | null) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? `${WHEN.format(date)} UTC` : "—";
}
