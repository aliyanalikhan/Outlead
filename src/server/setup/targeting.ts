import { splitLines, TARGETING_LIST_LIMITS, TARGETING_TEXT_LIMITS } from "@/lib/setup-options";

type TextKey = keyof typeof TARGETING_TEXT_LIMITS;
type ListKey = keyof typeof TARGETING_LIST_LIMITS;
const TEXT_KEYS = Object.keys(TARGETING_TEXT_LIMITS) as TextKey[];
const LIST_KEYS = Object.keys(TARGETING_LIST_LIMITS) as ListKey[];

export type Targeting = Record<TextKey, string> & Record<ListKey, string[]>;
type Stored = Record<TextKey, string | null> & Record<ListKey, string[]>;

/** The eight targeting fields as a form posts them: text trimmed, lists one item per line. */
export function readTargeting(formData: FormData): Targeting {
  const value = (key: string) => String(formData.get(key) ?? "").replace(/\r\n/g, "\n").trim();
  return Object.fromEntries([
    ...TEXT_KEYS.map((key) => [key, value(key)]),
    ...LIST_KEYS.map((key) => [key, splitLines(value(key))]),
  ]) as Targeting;
}

/** The fields that differ from what is stored. A form sent without edits changes nothing. */
export function changedTargeting(current: Stored, next: Targeting): Partial<Targeting> {
  const text = (v: string | null) => (v ?? "").replace(/\r\n/g, "\n").trim();
  const list = (v: string[]) => JSON.stringify(splitLines(v.join("\n")));
  return Object.fromEntries([
    ...TEXT_KEYS.filter((key) => text(current[key]) !== text(next[key])).map((key) => [key, next[key]]),
    ...LIST_KEYS.filter((key) => list(current[key]) !== list(next[key])).map((key) => [key, next[key]]),
  ]);
}
