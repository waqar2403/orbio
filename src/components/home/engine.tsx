import Link from "next/link";
import { ArrowRight, Globe, ListTree, ScanText, Search, ShieldCheck } from "lucide-react";
import { EngineGlyph } from "@/components/engine-glyph";

export type EngineStep = { endpoint: "Maps" | "Scrape" | "Search" | "Answers"; job: string; detail: string; calls: number };
export type EngineStat = { value: string; label: string };

const ICON = { Maps: ListTree, Scrape: ScanText, Search: Search, Answers: ShieldCheck } as const;

// The dark band: the content engine and the four Olostep endpoints that feed it.
export function Engine({
  eyebrow,
  headlineA,
  headlineB,
  body,
  steps,
  inputLabel,
  outputLabel,
  runLabel,
  runHref,
  stats,
}: {
  eyebrow: string;
  headlineA: string;
  headlineB: string;
  body: string;
  steps: EngineStep[];
  inputLabel: string;
  outputLabel: string;
  runLabel: string;
  runHref?: string;
  stats: EngineStat[];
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
            {steps.map((s, i) => {
              const Icon = ICON[s.endpoint];
              return (
                <li key={s.endpoint} className="grid min-w-0 content-start gap-4 rounded-2xl border border-white/10 bg-white/[0.04] p-5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-brand/25 px-2.5 py-1 text-xs font-medium text-blue-200">
                      <Icon className="size-3.5" /> Olostep {s.endpoint}
                    </span>
                    <span className="font-mono text-[11px] text-white/35">0{i + 1}</span>
                  </div>
                  <div className="flex items-baseline gap-2">
                    <span className="font-data text-4xl leading-none font-black text-engine-dot tabular-nums">{s.calls}</span>
                    <span className="text-xs text-white/50">{s.calls === 1 ? "call" : "calls"} in our last run</span>
                  </div>
                  <div>
                    <h3 className="font-medium">{s.job}</h3>
                    <p className="mt-1 text-sm leading-relaxed text-white/60">{s.detail}</p>
                  </div>
                  <Pulse index={i} />
                </li>
              );
            })}
          </ol>
          <Connector />
          <Endcap icon={<EngineGlyph dot="size-[4px]" tone="white" />} label={outputLabel} accent />
        </div>

        <div className="mt-12 rounded-2xl border border-white/10 bg-white/[0.03] p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            <p className="text-sm text-white/70">{runLabel}</p>
            {runHref && (
              <Link href={runHref} className="inline-flex items-center gap-1 rounded-full text-sm font-medium text-blue-300 hover:text-blue-200 focus-visible:ring-[3px] focus-visible:ring-blue-300/40 focus-visible:outline-none">
                Open this run <ArrowRight className="size-3.5" />
              </Link>
            )}
          </div>
          <dl className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-3 lg:grid-cols-6">
            {stats.map((s) => (
              <div key={s.label} className="grid content-start gap-1.5">
                <dt className="order-2 text-xs text-white/55">{s.label}</dt>
                <dd className="order-1 font-data text-3xl leading-none font-black text-white tabular-nums">
                  <StatValue value={s.value} />
                </dd>
              </div>
            ))}
          </dl>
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

// Doto draws ":" as two small crosses, so a time like 7:40 gets two plain dots instead.
function StatValue({ value }: { value: string }) {
  return value.split(":").map((part, i) => (
    <span key={i}>
      {i > 0 && (
        <>
          <span className="sr-only">:</span>
          {/* An empty inline-block sits on the baseline, so the dots are placed inside it at a third and two thirds of digit height. */}
          <span aria-hidden className="relative mx-[3px] inline-block h-[0.7em] w-[4px]">
            <span className="absolute top-[18%] left-0 size-[4px] rounded-full bg-current" />
            <span className="absolute bottom-[18%] left-0 size-[4px] rounded-full bg-current" />
          </span>
        </>
      )}
      {part}
    </span>
  ));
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
