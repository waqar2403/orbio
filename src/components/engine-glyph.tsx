import { cn } from "@/lib/utils";

// Orbio's marker for "Olostep at work": a 3x3 dot glyph shaped like a corner turn. Not Olostep's logo.
const ON = [0, 1, 2, 5, 8];

export function EngineGlyph({ className, dot = "size-[3px]", tone = "engine" }: { className?: string; dot?: string; tone?: "engine" | "white" }) {
  const [on, off] = tone === "white" ? ["bg-white", "bg-white/40"] : ["bg-engine-dot", "bg-engine-dot/30"];
  return (
    <span aria-hidden className={cn("inline-grid shrink-0 grid-cols-3 gap-[2px]", className)}>
      {Array.from({ length: 9 }, (_, i) => (
        <span key={i} className={cn("rounded-full", dot, ON.includes(i) ? on : off)} />
      ))}
    </span>
  );
}
