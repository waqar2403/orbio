import { EngineGlyph } from "@/components/engine-glyph";
import { OLOSTEP_ENDPOINTS, type OlostepUsage } from "@/lib/types";

// What Olostep did in one run: completed calls by endpoint, plus credits. Uses the dark engine surface.
export function OlostepUsageBar({
  usage,
  credits,
  title,
  sub,
  running,
}: {
  usage?: OlostepUsage;
  credits: number;
  title: string;
  sub: string;
  running?: boolean;
}) {
  const total = usage ? Object.values(usage).reduce((a, b) => a + b, 0) : 0;
  return (
    <section aria-label={title} className="surface-engine grid gap-3 rounded-xl px-4 py-3.5 sm:flex sm:flex-wrap sm:items-center sm:gap-x-7">
      <div className="flex min-w-0 items-center gap-2.5">
        <EngineGlyph dot="size-[4px]" />
        <div className="min-w-0 leading-tight">
          <div className="text-sm font-medium">{title}</div>
          <div className="text-xs text-white/55">{sub}</div>
        </div>
      </div>
      {usage ? (
        <dl className="grid grid-cols-4 gap-2 sm:flex sm:gap-6">
          {OLOSTEP_ENDPOINTS.map((e) => (
            <div key={e.id} className="flex flex-col-reverse gap-1 sm:flex-row-reverse sm:items-baseline sm:justify-end sm:gap-1.5" title={e.job}>
              <dt className="text-xs text-white/55">{usage[e.id] === 1 ? e.one : e.label}</dt>
              <dd className="font-data text-xl leading-none font-black text-engine-dot tabular-nums">{usage[e.id]}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="text-xs text-white/55">Counts by endpoint start with runs made after this update.</p>
      )}
      <div className="text-xs text-white/70 tabular-nums sm:ml-auto">
        {usage ? `${total} calls · ` : ""}
        {credits} credits{running ? " so far" : ""}
      </div>
    </section>
  );
}
