import { REVIEW_STEPS } from "@/lib/review";
import { cn } from "@/lib/utils";

export function StageTracker({ currentIndex }: { currentIndex: number }) {
  if (currentIndex < 0) return null;
  return (
    <ol className="grid grid-cols-4" aria-label="Campaign progress">
      {REVIEW_STEPS.map((label, i) => (
        <li key={label} aria-current={i === currentIndex ? "step" : undefined} className="min-w-0">
          <span className="flex items-center" aria-hidden>
            <span
              className={cn(
                "grid size-[22px] shrink-0 place-items-center rounded-full border font-mono text-[10.5px] font-medium",
                i < currentIndex && "border-transparent bg-foreground text-background",
                i === currentIndex && "border-transparent bg-[#0a7f53] text-white",
                i > currentIndex && "border-input bg-card text-muted-foreground",
              )}
            >
              {i < currentIndex ? "✓" : i + 1}
            </span>
            <span className={cn("mx-2 h-px flex-1", i < currentIndex ? "bg-foreground" : "bg-input")} />
          </span>
          <span className="mt-2.5 block pr-2 text-sm font-medium break-words">
            {label}
            {i < currentIndex && <span className="sr-only"> (done)</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
