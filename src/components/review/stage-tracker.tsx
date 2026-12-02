const STAGES = ["Finding leads", "Ready for review", "Sending", "Paused"];

export function StageTracker({ currentIndex }: { currentIndex: number }) {
  return (
    <ol className="flex flex-wrap gap-2 text-xs">
      {STAGES.map((label, i) => (
        <li
          key={label}
          className={`rounded-full px-3 py-1 ${
            i === currentIndex
              ? "bg-primary font-medium text-primary-foreground"
              : i < currentIndex
                ? "bg-muted text-foreground"
                : "border text-muted-foreground"
          }`}
        >
          {label}
        </li>
      ))}
    </ol>
  );
}
