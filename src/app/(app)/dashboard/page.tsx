import Link from "next/link";
import { Suspense } from "react";
import { connection } from "next/server";
import { ArrowRight, CalendarDays, ChevronRight, Search } from "lucide-react";
import { NewResearchButton } from "@/components/app-sidebar";
import { PageBody, PageHeader } from "@/components/page-header";
import { PlatformStack } from "@/components/platform-icon";
import { ReadyPosts } from "@/components/ready-posts";
import { StatusBadge } from "@/components/run/bits";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatDate, hostname, plural } from "@/lib/format";
import { postGroups } from "@/lib/posts";
import { overview } from "@/lib/stats";
import { visibleRuns } from "@/lib/access";
import { PHASES, progressOf } from "@/lib/types";

async function Dashboard() {
  await connection();
  const runs = await visibleRuns();
  const o = overview(runs);
  const groups = postGroups(runs);
  const running = runs.filter((r) => r.status === "running");
  // Research joins the lists once it reaches 100%. Until then it shows only in the progress banner above.
  const finished = runs.filter((r) => r.status !== "running");

  if (!runs.length) {
    return (
      <section className="dots-fade mt-10 grid place-items-center rounded-xl border px-6 py-20 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-brand-soft text-brand">
          <Search className="size-5" />
        </span>
        <h2 className="mt-4 text-xl font-semibold tracking-tight">Start your first run</h2>
        <p className="mt-2 max-w-md text-muted-foreground">
          Share your website, one feature and who it helps. Orbio finds conversations about the problem, checks the quotes and drafts posts for X and LinkedIn.
        </p>
        <Button asChild className="mt-6">
          <Link href="/research/new">New research</Link>
        </Button>
      </section>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-10">
      {running.map((r) => {
        const { percent, phase } = progressOf(r);
        return (
          <Link
            key={r.id}
            href={`/runs/${r.id}`}
            className="group flex items-center gap-4 rounded-xl border border-brand/30 bg-brand-soft px-4 py-3 transition-colors hover:border-brand/60"
          >
            <span className="size-2 shrink-0 animate-dot rounded-full bg-brand" />
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-medium">Researching {r.brief?.name ?? hostname(r.input.productUrl)}</div>
              <div className="truncate text-xs text-muted-foreground">
                {PHASES[phase].label} · {percent}%
              </div>
            </div>
            <span className="text-sm text-brand-ink">Watch</span>
            <ChevronRight className="size-4 text-brand-ink transition-transform group-hover:translate-x-0.5" />
          </Link>
        );
      })}

      <section className="grid min-w-0 grid-cols-1 gap-4">
        <h2 className="text-xl font-medium tracking-[-0.02em]">Posts by research</h2>
        {groups.length ? (
          <ReadyPosts groups={groups} />
        ) : (
          <p className="text-sm text-muted-foreground">Your posts will appear here once a research run has posts ready to review.</p>
        )}
      </section>

      {finished.length > 0 && (
        <section className="grid grid-cols-1 gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-medium tracking-[-0.02em]">Recent research</h2>
            {finished.length > 5 && (
              <Link href="/runs" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
                All runs <ArrowRight className="size-3.5" />
              </Link>
            )}
          </div>
          <ul className="divide-y rounded-xl border">
            {finished.slice(0, 5).map((r) => {
              const posts = (r.posts ?? []).filter((p) => !p.rejected).length;
              return (
                <li key={r.id}>
                  <Link href={`/runs/${r.id}`} className="group flex items-center gap-4 px-4 py-3 hover:bg-muted/40">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium">{r.brief?.name ?? hostname(r.input.productUrl)}</span>
                        <StatusBadge status={r.status} />
                      </div>
                      <div className="truncate text-sm text-muted-foreground">{r.input.feature}</div>
                    </div>
                    {(r.evidence?.length ?? 0) > 0 && (
                      <span className="hidden items-center gap-2 text-sm text-muted-foreground sm:inline-flex">
                        <PlatformStack platforms={r.evidence!.map((e) => e.platform)} />
                        {r.evidence!.length}
                      </span>
                    )}
                    <span className="hidden w-20 text-right text-sm tabular-nums md:block">{r.status === "done" ? plural(posts, "post") : ""}</span>
                    <span className="hidden w-28 text-right text-xs text-muted-foreground lg:block" suppressHydrationWarning>
                      {formatDate(r.createdAt)}
                    </span>
                    <ChevronRight className="size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted-foreground">
            {plural(o.runs, "run")} · {o.conversations.toLocaleString()} conversations found · {o.quotes.verified} of {o.quotes.total} quotes verified
          </p>
        </section>
      )}
    </div>
  );
}

export default function OverviewPage() {
  return (
    <>
      <PageHeader trail={[{ label: "Overview" }]} actions={<NewResearchButton />} />
      <PageBody>
        <div className="mb-6 flex items-center justify-between">
          <h1 className="text-[28px] leading-tight font-medium tracking-[-0.025em]">Overview</h1>
          <Button asChild variant="outline">
            <Link href="/planner">
              <CalendarDays /> Planner
            </Link>
          </Button>
        </div>
        <Suspense
          fallback={
            <div className="grid gap-5 md:grid-cols-2">
              <Skeleton className="h-96 rounded-xl" />
              <Skeleton className="h-96 rounded-xl" />
            </div>
          }
        >
          <Dashboard />
        </Suspense>
      </PageBody>
    </>
  );
}
