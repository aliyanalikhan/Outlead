import { REVIEW_STEPS } from "@/lib/review";
import { cn } from "@/lib/utils";

export function StageTracker({ currentIndex }: { currentIndex: number }) {
  if (currentIndex < 0) return null;
  return (
    <ol className="grid grid-cols-2 gap-px overflow-hidden rounded-[10px] border bg-border sm:grid-cols-4" aria-label="Campaign progress">
      {REVIEW_STEPS.map((label, i) => (
        <li
          key={label}
          aria-current={i === currentIndex ? "step" : undefined}
          className={cn(
            "border-t-2 bg-card px-4 py-3",
            i < currentIndex ? "border-t-foreground" : i === currentIndex ? "border-t-[#0a7f53]" : "border-t-transparent",
          )}
        >
          <span className="font-mono text-[11px] text-muted-foreground">0{i + 1}</span>
          <span className="mt-1 block font-medium">
            {label}
            {i < currentIndex && <span className="sr-only"> (done)</span>}
          </span>
          <span className="block text-xs text-muted-foreground" aria-hidden>
            {i < currentIndex ? "Done" : i === currentIndex ? "Current step" : "Next"}
          </span>
        </li>
      ))}
    </ol>
  );
}
