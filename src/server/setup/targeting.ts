import "server-only";

export const TARGETING_FIELDS = [
  "offer",
  "customerProblem",
  "targetRole",
  "targetGeography",
  "targetCompanySize",
  "positiveCriteria",
  "negativeCriteria",
  "keywords",
] as const;

export type TargetingInput = {
  offer?: string | null;
  customerProblem?: string | null;
  targetRole?: string | null;
  targetGeography?: string | null;
  targetCompanySize?: string | null;
  positiveCriteria?: string[];
  negativeCriteria?: string[];
  keywords?: string | null;
};

const normStr = (v: string | null | undefined) => (v ?? "").trim();
const normArr = (v: string[] | undefined) => (v ?? []).map((s) => s.trim()).filter(Boolean);

export function hasTargetingChanged(current: TargetingInput, next: TargetingInput): boolean {
  if (normStr(current.offer) !== normStr(next.offer)) return true;
  if (normStr(current.customerProblem) !== normStr(next.customerProblem)) return true;
  if (normStr(current.targetRole) !== normStr(next.targetRole)) return true;
  if (normStr(current.targetGeography) !== normStr(next.targetGeography)) return true;
  if (normStr(current.targetCompanySize) !== normStr(next.targetCompanySize)) return true;
  if (normStr(current.keywords) !== normStr(next.keywords)) return true;
  if (JSON.stringify(normArr(current.positiveCriteria)) !== JSON.stringify(normArr(next.positiveCriteria))) {
    return true;
  }
  if (JSON.stringify(normArr(current.negativeCriteria)) !== JSON.stringify(normArr(next.negativeCriteria))) {
    return true;
  }
  return false;
}
