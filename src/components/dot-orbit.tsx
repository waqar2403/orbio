// Decorative dot-matrix orbit for the landing hero. Pure SVG, no JS.
const RINGS = [
  { r: 70, n: 28, lit: [0.05, 0.3] },
  { r: 120, n: 44, lit: [0.55, 0.85] },
  { r: 170, n: 60, lit: [0.15, 0.42] },
  { r: 220, n: 76, lit: [0.62, 0.95] },
];

export function DotOrbit({ className }: { className?: string }) {
  return (
    <svg viewBox="-240 -240 480 480" className={className} aria-hidden>
      {RINGS.map((ring, ri) => (
        // fill-box makes each ring spin around its own center. The default (view-box) spins it around the
        // SVG's corner, which carried the dots out of view after a few seconds.
        <g key={ri} className="origin-center animate-orbit [transform-box:fill-box]" style={{ animationDuration: `${80 + ri * 30}s`, animationDirection: ri % 2 ? "reverse" : "normal" }}>
          {Array.from({ length: ring.n }, (_, i) => {
            const t = i / ring.n;
            const a = t * Math.PI * 2;
            const lit = t >= ring.lit[0] && t <= ring.lit[1];
            return (
              <circle
                key={i}
                cx={(Math.cos(a) * ring.r).toFixed(2)}
                cy={(Math.sin(a) * ring.r).toFixed(2)}
                r={lit ? 3.2 : 2.4}
                fill={lit ? "#2563eb" : "#cbd5e1"}
                opacity={lit ? 0.35 + 0.65 * Math.sin(((t - ring.lit[0]) / (ring.lit[1] - ring.lit[0])) * Math.PI) : 0.7}
              />
            );
          })}
        </g>
      ))}
    </svg>
  );
}
