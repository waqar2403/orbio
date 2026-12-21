import { Globe, type LucideIcon } from "lucide-react";
import { EngineGlyph } from "@/components/engine-glyph";

export type EngineStep = { icon: LucideIcon; source: string; job: string; detail: string };

export function Engine({
  eyebrow,
  headlineA,
  headlineB,
  body,
  steps,
  inputLabel,
  outputLabel,
}: {
  eyebrow: string;
  headlineA: string;
  headlineB: string;
  body: string;
  steps: EngineStep[];
  inputLabel: string;
  outputLabel: string;
}) {
  return (
    <section id="engine" aria-labelledby="engine-title" className="relative scroll-mt-14 overflow-hidden bg-engine text-white">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(96,165,250,0.35)_1.2px,transparent_1.7px)] [background-size:18px_18px] [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent_75%)]"
      />
      <div aria-hidden className="pointer-events-none absolute -top-40 left-1/2 h-80 w-[46rem] max-w-full -translate-x-1/2 rounded-full bg-brand/30 blur-[120px]" />
      <div className="relative mx-auto max-w-6xl px-5 py-24 sm:px-8 sm:py-32">
        <div className="text-center">
          <p className="inline-flex items-center gap-2 text-sm font-medium text-blue-300">
            <EngineGlyph /> {eyebrow}
          </p>
          <h2 id="engine-title" className="mt-3 text-4xl leading-[1.02] font-semibold tracking-[-0.035em] text-balance sm:text-5xl lg:text-6xl">
            {headlineA}
            <br />
            <span className="text-white/45">{headlineB}</span>
          </h2>
          <p className="mx-auto mt-5 max-w-2xl text-lg text-pretty text-white/65">{body}</p>
        </div>

        <div className="mt-14 grid justify-items-center">
          <Endcap icon={<Globe className="size-4" />} label={inputLabel} />
          <Connector />
          <ol className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {steps.map((step, i) => (
              <li key={step.job} className="grid min-w-0 grid-rows-[auto_1fr_auto] gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-brand/25 px-2.5 py-1 text-xs font-medium text-blue-200">
                  <step.icon className="size-3.5" /> {step.source}
                </span>
                <div>
                  <h3 className="font-medium">{step.job}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-white/60">{step.detail}</p>
                </div>
                <Pulse index={i} />
              </li>
            ))}
          </ol>
          <Connector />
          <Endcap icon={<EngineGlyph dot="size-[4px]" tone="white" />} label={outputLabel} accent />
        </div>

      </div>
    </section>
  );
}

function Endcap({ icon, label, accent }: { icon: React.ReactNode; label: string; accent?: boolean }) {
  return (
    <div
      className={
        "flex w-fit items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium " +
        (accent ? "border-brand bg-brand text-white shadow-[0_8px_30px_-8px_rgba(37,99,235,0.7)]" : "border-white/15 bg-white/[0.06] text-white/85")
      }
    >
      {icon}
      <span>{label}</span>
    </div>
  );
}

// Three dots between the input, the steps and the output.
function Connector() {
  return (
    <div aria-hidden className="grid gap-1 py-2">
      {[0, 1, 2].map((i) => (
        <span key={i} className="size-1 rounded-full bg-engine-dot/60" />
      ))}
    </div>
  );
}

// A short row of dots that light up in sequence along the pipeline.
function Pulse({ index }: { index: number }) {
  return (
    <div aria-hidden className="flex gap-1">
      {Array.from({ length: 10 }, (_, i) => (
        <span key={i} className="size-1 animate-dot rounded-full bg-engine-dot/70" style={{ animationDelay: `${index * 400 + i * 90}ms` }} />
      ))}
    </div>
  );
}
