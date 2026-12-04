import { Loader2 } from "lucide-react";

/**
 * Shows that background work is running. The provider reports no per-step progress,
 * so the steps pulse in turn and none is ever marked done.
 */
export function Working({ steps }: { steps: string[] }) {
  return (
    <div className="mt-4 flex flex-col gap-3">
      <div className="h-1 overflow-hidden rounded-full bg-muted" role="progressbar" aria-label="Work in progress">
        <div className="h-full w-full bg-[#0a7f53] motion-safe:animate-pulse" />
      </div>
      <ul className="flex flex-col gap-2 text-sm text-muted-foreground">
        {steps.map((step, i) => (
          <li key={step} className="flex items-center gap-2">
            <Loader2
              className="size-4 shrink-0 text-[#0a7f53] motion-safe:animate-spin"
              style={{ animationDelay: `${i * -0.33}s` }}
              aria-hidden
            />
            <span className="motion-safe:animate-pulse" style={{ animationDelay: `${i * 0.6}s` }}>
              {step}…
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
