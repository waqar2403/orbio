import { PostizConnect } from "@/components/postiz-connect";
import { ProvidedNotice } from "@/components/provided-notice";
import { Suspense } from "react";
import { connection } from "next/server";
import { Check, Circle } from "lucide-react";
import { PageBody, PageHeader, PageTitle } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { OlostepMark } from "@/components/olostep-mark";
import { BrandIcon } from "@/components/platform-icon";
import type { BrandId } from "@/lib/brand-icons";
import { Skeleton } from "@/components/ui/skeleton";

const LOGO: Record<string, BrandId | undefined> = { DEEPSEEK_API_KEY: "deepseek", ANTHROPIC_API_KEY: "claude" };

const SERVICES = [
  { env: "OLOSTEP_API_KEY", name: "Olostep", role: "Reads product pages, searches X, Reddit, Hacker News and more, and checks claims with Answers.", required: true, where: "olostep.com dashboard, API keys" },
  { env: "QWEN_API_KEY", name: "Qwen", role: "Plans searches, groups problems, writes and checks the posts. Runs through ModelScope.", required: false, where: "modelscope.ai, access tokens" },
  { env: "DEEPSEEK_API_KEY", name: "DeepSeek", role: "Same job as Qwen. Takes over a step when Qwen fails, or does all of it when there's no Qwen key.", required: false, where: "platform.deepseek.com, API keys" },
  { env: "ANTHROPIC_API_KEY", name: "Claude", role: "Same job as Qwen. Takes over when its key is set.", required: false, where: "platform.claude.com, API keys" },
].filter((s) => s.env !== "ANTHROPIC_API_KEY" || process.env.ANTHROPIC_API_KEY);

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
                {s.env === "OLOSTEP_API_KEY" ? (
                  <OlostepMark className="size-7 shrink-0" />
                ) : LOGO[s.env] ? (
                  <span className="grid size-7 place-items-center rounded-md border bg-background">
                    <BrandIcon id={LOGO[s.env]!} className="size-4" />
                  </span>
                ) : (
                  <span className="grid size-7 place-items-center rounded-md border bg-background text-xs font-semibold">{s.name.charAt(0)}</span>
                )}
                <span className="font-medium">{s.name}</span>
                {!s.required && !on && <Badge variant="secondary">Optional</Badge>}
              </div>
              <p className="mt-0.5 text-sm text-muted-foreground">{s.role}</p>
              {!on && (
                <p className="mt-2 text-sm">
                  Add <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">{s.env}=</code> to{" "}
                  <code className="rounded bg-muted px-1 py-0.5 font-mono text-xs">.env.local</code> on the server and restart. Get a key from {s.where}.
                </p>
              )}
            </div>
            {on ? (
              <span className="inline-flex items-center gap-1.5 text-sm font-medium text-brand">
                <Check className="size-4" /> Provided by Orbio
              </span>
            ) : (
              <span className={`inline-flex items-center gap-1.5 text-sm ${s.required ? "text-warn" : "text-muted-foreground"}`}>
                <Circle className="size-3.5" /> {s.required ? "Needed" : "Not connected"}
              </span>
            )}
          </li>
        );
      })}
      <li>
        <PostizConnect />
      </li>
    </ul>
  );
}

export default function SettingsPage() {
  return (
    <>
      <PageHeader trail={[{ label: "Settings" }]} />
      <PageBody>
        <PageTitle title="Settings" description="The services Orbio uses for your account." />
        <div className="mt-8 grid gap-10">
          <section className="grid gap-3">
            <div>
              <h2 className="font-medium">Connections</h2>
              <p className="text-sm text-muted-foreground">Keys stay on the server. They are never shown or sent to the browser.</p>
            </div>
            <ProvidedNotice />
            <Suspense fallback={<Skeleton className="h-60 w-full rounded-xl" />}>
              <Connections />
            </Suspense>
          </section>
        </div>
      </PageBody>
    </>
  );
}
