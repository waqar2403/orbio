import Link from "next/link";
import { provider } from "@/lib/llm";
import { Suspense } from "react";
import { connection } from "next/server";
import { Check, Circle } from "lucide-react";
import { PageBody, PageHeader, PageTitle } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { BrandIcon } from "@/components/platform-icon";
import type { BrandId } from "@/lib/brand-icons";
import { Skeleton } from "@/components/ui/skeleton";

const LOGO: Record<string, BrandId | undefined> = { DEEPSEEK_API_KEY: "deepseek", ANTHROPIC_API_KEY: "claude" };

const SERVICES = [
  { env: "OLOSTEP_API_KEY", name: "Olostep", role: "Reads product pages, searches X, Reddit, Hacker News and more, and checks claims with Answers.", required: true, where: "olostep.com dashboard, API keys" },
  { env: "DEEPSEEK_API_KEY", name: "DeepSeek", role: "Plans searches, groups problems, writes stories and posts. Used when no Claude key is set.", required: false, where: "platform.deepseek.com, API keys" },
  { env: "ANTHROPIC_API_KEY", name: "Claude", role: "Same job as DeepSeek. Takes over when its key is set.", required: false, where: "platform.claude.com, API keys" },
];

async function Connections() {
  await connection();
  return (
    <ul className="divide-y rounded-xl border">
      {SERVICES.map((s) => {
        const on = !!process.env[s.env];
        return (
          <li key={s.env} className="grid gap-3 p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {LOGO[s.env] ? (
                  <span className="grid size-7 place-items-center rounded-md border bg-background">
                    <BrandIcon id={LOGO[s.env]!} className="size-4" />
                  </span>
                ) : (
                  <span className="grid size-7 place-items-center rounded-md border bg-background text-xs font-semibold">{s.name.charAt(0)}</span>
                )}
                <span className="font-medium">{s.name}</span>
                {!s.required && <Badge variant="secondary">Optional</Badge>}
              </div>
              <p className="mt-0.5 text-sm text-muted-foreground">{s.role}</p>
              {!on && (
                <p className="mt-2 text-sm">
                  Add <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">{s.env}=</code> to{" "}
                  <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">.env.local</code> and restart. Get a key from {s.where}.
                </p>
              )}
            </div>
            {on ? (
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-brand">
                <Check className="size-4" /> Connected
              </span>
            ) : (
              <span className={`inline-flex items-center gap-1.5 text-sm ${s.required ? "text-warn" : "text-muted-foreground"}`}>
                <Circle className="size-3.5" /> {s.required ? "Needed" : "Not connected"}
              </span>
            )}
          </li>
        );
      })}
      <li className="grid gap-3 p-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div>
          <div className="flex items-center gap-2">
            <span className="grid size-7 place-items-center rounded-md border bg-background">
              <BrandIcon id="postiz" className="size-4" />
            </span>
            <span className="font-medium">Postiz</span>
            <Badge variant="secondary">Demo</Badge>
          </div>
          <p className="mt-0.5 text-sm text-muted-foreground">Try drafts, scheduling and publishing for X and LinkedIn. Nothing goes live.</p>
        </div>
        <Link href="/planner" className="text-sm font-medium text-brand hover:underline">Open planner</Link>
      </li>
    </ul>
  );
}

async function ModelInfo() {
  await connection();
  const p = provider();
  const rows: [string, string][] = p
    ? [
        ["In use", `${p.name}: ${p.model}`],
        ["Reasoning", p.id === "claude" ? "Adaptive thinking. A safety decline is retried on another model." : "Thinking mode on. Replies are checked against a schema and retried up to twice if they don't match."],
      ]
    : [["In use", "None. Add DEEPSEEK_API_KEY or ANTHROPIC_API_KEY."]];
  return (
    <dl className="divide-y rounded-xl border">
      {rows.map(([k, v]) => (
        <div key={k} className="grid gap-1 p-4 sm:grid-cols-[160px_minmax(0,1fr)]">
          <dt className="text-sm font-medium">{k}</dt>
          <dd className="text-sm text-muted-foreground">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

const RULES = [
  ["Quotes", "Kept only if they appear word for word in the text Olostep returned."],
  ["Problems", "Need at least 2 different people and a strong fit with the feature."],
  ["Product claims", "Every claim in a post must point to a fact quoted from your own pages."],
  ["X posts", "Held back if they run over 280 characters with the link."],
  ["Key claims", "Checked on the live web with Olostep Answers before posting."],
];

export default function SettingsPage() {
  return (
    <>
      <PageHeader trail={[{ label: "Settings" }]} />
      <PageBody>
        <PageTitle title="Settings" description="Connections and the checks every run applies." />
        <div className="mt-8 grid gap-10">
          <section className="grid gap-3">
            <div>
              <h2 className="font-medium">Connections</h2>
              <p className="text-sm text-muted-foreground">Keys stay in .env.local on this machine. They are never shown or sent to the browser.</p>
            </div>
            <Suspense fallback={<Skeleton className="h-60 w-full rounded-xl" />}>
              <Connections />
            </Suspense>
          </section>
          <section className="grid gap-3">
            <div>
              <h2 className="font-medium">Checks</h2>
              <p className="text-sm text-muted-foreground">Code applies these to every run. The model can&apos;t skip them.</p>
            </div>
            <dl className="divide-y rounded-xl border">
              {RULES.map(([k, v]) => (
                <div key={k} className="grid gap-1 p-4 sm:grid-cols-[160px_minmax(0,1fr)]">
                  <dt className="text-sm font-medium">{k}</dt>
                  <dd className="text-sm text-muted-foreground">{v}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="grid gap-3">
            <h2 className="font-medium">Model</h2>
            <Suspense fallback={<Skeleton className="h-28 w-full rounded-xl" />}>
              <ModelInfo />
            </Suspense>
          </section>
        </div>
      </PageBody>
    </>
  );
}
