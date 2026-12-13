import { cn } from "@/lib/utils";

// Orbio mark: a 7x7 dot matrix. Faint dots trace an orbit; blue dots mark
// where the orbit is "lit", with a solid core in the middle.
const N = 7;
const C = (N - 1) / 2;
const DOTS = Array.from({ length: N * N }, (_, i) => {
  const x = i % N;
  const y = Math.floor(i / N);
  const d = Math.hypot(x - C, y - C);
  const ring = d > 2.2 && d < 3.3;
  const core = d < 0.8;
  const angle = Math.atan2(y - C, x - C);
  const lit = ring && angle > -2.6 && angle < -0.2;
  return { x, y, kind: core ? "core" : lit ? "lit" : ring ? "ring" : "off" };
});

export function OrbioMark({ className, tone = "dark" }: { className?: string; tone?: "dark" | "light" }) {
  const faint = tone === "dark" ? "rgba(255,255,255,0.28)" : "rgba(3,7,18,0.16)";
  return (
    <svg viewBox="0 0 28 28" className={cn("size-8", className)} aria-hidden>
      {tone === "dark" && <rect width="28" height="28" rx="7" fill="#2563eb" />}
      {DOTS.filter((d) => d.kind !== "off").map((d) => (
        <circle
          key={`${d.x}-${d.y}`}
          cx={5 + d.x * 3}
          cy={5 + d.y * 3}
          r={d.kind === "core" ? 1.5 : 1.05}
          fill={d.kind === "ring" ? faint : tone === "dark" ? "#ffffff" : "#2563eb"}
        />
      ))}
    </svg>
  );
}

// The name in the dot matrix face used for numbers, in ink black.
export function Wordmark({ className }: { className?: string }) {
  return <span className={cn("font-data leading-none font-black tracking-wide text-foreground", className)}>Orbio</span>;
}

export function OrbioLogo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <OrbioMark className="size-7" />
      <Wordmark className="text-xl" />
    </span>
  );
}
