import { Sparkles } from "lucide-react";
import { cn } from "@/lib/utils";

// Every account uses Orbio's Qwen and Olostep keys for now, so nobody needs their own to start.
export function ProvidedNotice({ className, compact }: { className?: string; compact?: boolean }) {
  return (
    <div className={cn("flex items-start gap-3 rounded-xl border border-brand/25 bg-brand-soft/60 px-4 py-3 text-sm text-brand-ink", className)}>
      <Sparkles className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
      <p>
        <b className="font-semibold">For a limited time, Orbio provides Qwen and Olostep.</b>{" "}
        {compact ? (
          "No API keys needed to start."
        ) : (
          <>
            Research and writing run on our keys, so you can start without your own. Postiz starts in demo mode until you connect yours.
            <span className="mt-1.5 flex items-center gap-3 text-xs text-brand-ink/80">
              <span className="inline-flex items-center gap-1">
                <span aria-hidden className="grid size-3.5 place-items-center rounded-[3px] bg-[#615ced] text-[8px] font-bold text-white">Q</span> Qwen
              </span>
              <span className="inline-flex items-center gap-1">
                <span aria-hidden className="grid size-3.5 place-items-center rounded-[3px] bg-foreground text-[8px] font-bold text-background">O</span> Olostep
              </span>
            </span>
          </>
        )}
      </p>
    </div>
  );
}
