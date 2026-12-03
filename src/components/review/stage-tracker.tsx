import { REVIEW_STEPS } from "@/lib/review";

export function StageTracker({ currentIndex }: { currentIndex: number }) {
  if (currentIndex < 0) return null;
  return (
    <ol className="flex flex-wrap gap-2 text-xs" aria-label="Campaign progress">
      {REVIEW_STEPS.map((label, i) => (
        <li
          key={label}
          aria-current={i === currentIndex ? "step" : undefined}
          className={`rounded-full px-3 py-1 ${
            i === currentIndex
              ? "bg-primary font-medium text-primary-foreground"
              : i < currentIndex
                ? "bg-muted text-foreground"
                : "border text-muted-foreground"
          }`}
        >
          <span className="font-mono">{i + 1}</span> {label}
          {i < currentIndex && <span className="sr-only"> (done)</span>}
        </li>
      ))}
    </ol>
  );
}
