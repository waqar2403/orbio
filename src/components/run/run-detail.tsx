"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ExternalLink, FileDown, FileSearch, Loader2, MessagesSquare, MoreHorizontal, Plus, RotateCw, Search, ShieldCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PlatformIcon, PlatformStack } from "@/components/platform-icon";
import { RUNS_CHANGED } from "@/components/app-sidebar";
import { TonePicker, tonesReady } from "@/components/tone-picker";
import { cn } from "@/lib/utils";
import { compact, duration, evidenceSource, formatDate, hostname, plural, reach, tidy, traction } from "@/lib/format";
import { classifyLink, LINK_KIND } from "@/lib/links";
import { quoteStats } from "@/lib/stats";
import {
  DEFAULT_TONES,
  DEPTHS,
  PHASES,
  PLATFORM_LABEL,
  postKey,
  progressOf,
  toneLabel,
  type Cluster,
  type Evidence,
  type Net,
  type Platform,
  type Post,
  type Run,
  type ToneChoice,
} from "@/lib/types";
import { EmptyState, Notice, StatusBadge } from "./bits";
import { ClaimChip, PostCard } from "./post-card";

function useRun(id: string, initial: Run | null) {
  const [run, setRun] = useState<Run | null>(initial);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (initial && initial.status !== "running") return;
    let stop = false;
    let finished = false;
    let busy = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (stop || finished || busy) return;
      busy = true;
      clearTimeout(timer);
      try {
        // A request that hangs (a dropped connection, a paused background tab) must not stop the updates.
        const res = await fetch(`/api/runs/${id}`, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
        if (res.ok) {
          const data: Run = await res.json();
          if (stop) return;
          setRun(data);
          if (data.status !== "running") {
            finished = true;
            window.dispatchEvent(new Event(RUNS_CHANGED));
          }
        }
      } catch {
      } finally {
        busy = false;
      }
      if (!stop && !finished) timer = setTimeout(tick, 1500);
    };
    // Coming back to the tab, or back online, checks at once instead of waiting.
    const wake = () => {
      if (document.visibilityState === "visible") tick();
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    window.addEventListener("online", wake);
    tick();
    const clock = setInterval(() => setTick((n) => n + 1), 1000);
    return () => {
      stop = true;
      clearTimeout(timer);
      clearInterval(clock);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener("online", wake);
    };
  }, [id, initial]);
  // A router refresh carries the newest planner state without losing open story tabs.
  return [run && initial ? { ...run, postiz: initial.postiz } : run, setRun] as const;
}

export function RunDetail({ id, initial, canDelete = true }: { id: string; initial: Run | null; canDelete?: boolean }) {
  const [run, setRun] = useRun(id, initial);
  const router = useRouter();
  const [tab, setTab] = useState<string | null>(null);
  const [focus, setFocus] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [more, setMore] = useState(false);

  if (!run) {
    return (
      <EmptyState
        icon={<FileSearch />}
        title="Run not found"
        action={
          <Button asChild variant="outline">
            <Link href="/runs">Back to runs</Link>
          </Button>
        }
      >
        It may have been deleted, or the link is wrong.
      </EmptyState>
    );
  }

  const ev = new Map((run.evidence ?? []).map((e) => [e.id, e]));
  const q = quoteStats(run);
  const evidence = run.evidence ?? [];
  const posts = (run.posts ?? []).filter((p) => !p.rejected);
  const problems = run.clusters ?? [];
  const used = usedClusters(run);
  const running = run.status === "running";
  const current = tab ?? (posts.length ? "content" : problems.length ? "intent" : "details");
  const name = run.brief?.name ?? hostname(run.input.productUrl);
  const canWriteMore = !running && !!run.brief && (run.stories ?? []).some((s) => s.checks[0]?.verdict !== "contradicted");
  const deleteButton = canDelete && (
    <Button variant="outline" size="sm" onClick={() => setConfirmDelete(true)} className="text-destructive hover:text-destructive">
      <Trash2 /> Delete
    </Button>
  );
  const rerunHref = `/research/new?${new URLSearchParams({
    productUrl: run.input.productUrl,
    docsUrl: run.input.docsUrl ?? "",
    feature: run.input.feature,
    buyer: run.input.buyer,
    depth: run.input.depth ?? "standard",
    ...(run.input.sources ? { sources: run.input.sources.join(",") } : {}),
    ...(run.input.postCounts
      ? { xPosts: String(run.input.postCounts.x), linkedinPosts: String(run.input.postCounts.linkedin) }
      : run.input.postCount
        ? { posts: String(run.input.postCount) }
        : {}),
  })}`;
  const updatePost = (p: Post) =>
    setRun({
      ...run,
      posts: run.posts?.map((x) => (postKey(x) === postKey(p) ? p : x)),
    });
  const showIntent = (clusterId: string) => {
    setFocus(clusterId);
    setTab("intent");
    requestAnimationFrame(() => document.getElementById(`problem-${clusterId}`)?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };

  return (
    <div className="grid min-w-0 gap-6">
      <header className="grid gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-[28px] leading-tight font-medium tracking-[-0.025em]">{name}</h1>
              <StatusBadge status={run.status} />
            </div>
            <p className="mt-1 max-w-3xl text-muted-foreground">{run.input.feature}</p>
          </div>
          {run.status !== "running" && (
            <div className="flex items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <a href={`/api/runs/${run.id}/export`} download>
                  <FileDown /> Export
                </a>
              </Button>
              {deleteButton}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" size="icon-sm" aria-label="More actions">
                    <MoreHorizontal />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem asChild>
                    <Link href={rerunHref}>
                      <RotateCw /> Run again
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem asChild>
                    <a href={run.input.productUrl} target="_blank" rel="noreferrer">
                      <ExternalLink /> Open {hostname(run.input.productUrl)}
                    </a>
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
          {run.status === "running" && <div className="flex items-center gap-2">{deleteButton}</div>}
        </div>

        {!running && (
          <>
            <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border bg-muted/30 px-4 py-3 text-sm">
              <Fact label="Posts">
                <b className="font-semibold tabular-nums">{posts.length}</b>
              </Fact>
              <Fact label="Buyer problems">
                <b className="font-semibold tabular-nums">{problems.length ? `${used.size} of ${problems.length} used` : "None"}</b>
              </Fact>
              <Fact label="Conversations">
                {evidence.length > 0 && <PlatformStack platforms={evidence.map((e) => e.platform)} className="mr-2" />}
                <b className="font-semibold tabular-nums">{evidence.length}</b>
              </Fact>
              <Fact label="Quotes verified">
                <ShieldCheck className="mr-1 size-4 text-brand" />
                <b className="font-semibold tabular-nums">{q.total ? `${q.verified} of ${q.total}` : "None"}</b>
              </Fact>
              <span className="ml-auto text-xs text-muted-foreground" suppressHydrationWarning>
                {formatDate(run.createdAt)} · {duration(run)}
              </span>
            </dl>
          </>
        )}
      </header>

      {running && (
        <>
          <ProgressCard run={run} />
          <div className="grid gap-4" aria-hidden>
            {Array.from({ length: Math.min(3, run.input.postCount ?? 3) }, (_, i) => (
              <Skeleton key={i} className="h-56 w-full rounded-xl" />
            ))}
          </div>
        </>
      )}
      {run.status === "failed" && (
        <Notice
          tone="error"
          title="The run stopped"
          action={
            <Button asChild size="sm" variant="outline">
              <Link href={rerunHref}>Try again</Link>
            </Button>
          }
        >
          {run.error}
        </Notice>
      )}
      {run.abstainReason && (
        <Notice tone="warn" title="No posts this time, on purpose">
          {run.abstainReason}
        </Notice>
      )}

      {!running && (
        <Tabs value={current} onValueChange={setTab} className="min-w-0">
          <TabsList>
            <TabsTrigger value="content">Content{posts.length ? ` · ${posts.length}` : ""}</TabsTrigger>
            <TabsTrigger value="intent">Buyer intent{problems.length ? ` · ${problems.length}` : ""}</TabsTrigger>
            <TabsTrigger value="sources">Sources{evidence.length ? ` · ${evidence.length}` : ""}</TabsTrigger>
            <TabsTrigger value="details">Details</TabsTrigger>
          </TabsList>

          <TabsContent value="content" className="mt-5 grid gap-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <SectionHead
                title={posts.length ? plural(posts.length, "post") : "No posts yet"}
                sub="Each post takes one buyer problem from this research and a different way into it."
              />
              {canWriteMore && (
                <Button size="sm" variant="outline" onClick={() => setMore(true)}>
                  <Plus /> More posts
                </Button>
              )}
            </div>
            {posts.length ? (
              <div className="grid gap-6">
                {posts.map((p, i) => (
                  <PostCard key={postKey(p)} n={i + 1} run={run} post={p} ev={ev} onPostChange={updatePost} onShowIntent={showIntent} />
                ))}
              </div>
            ) : (
              <EmptyState icon={<MessagesSquare />} title="No posts in this run">
                Posts are written only from problems that at least 2 people raised in their own words.
              </EmptyState>
            )}
          </TabsContent>

          <TabsContent value="intent" className="mt-5 grid gap-5">
            <SectionHead
              title="What buyers are struggling with"
              sub="Problems people raised in their own words, grouped by what hurts. They show the intent around the problem your product solves, and every post starts from one of them."
            />
            {problems.length ? (
              <div className="grid gap-4">
                {[...problems]
                  .sort((a, b) => Number(used.has(b.id)) - Number(used.has(a.id)))
                  .map((c) => (
                    <IntentCard key={c.id} run={run} c={c} ev={ev} posts={posts} focused={focus === c.id} />
                  ))}
              </div>
            ) : (
              <EmptyState icon={<MessagesSquare />} title="No shared problems found">
                No problem was raised by at least 2 different people.
              </EmptyState>
            )}
          </TabsContent>

          <TabsContent value="sources" className="mt-5 grid gap-3">
            <SectionHead title="Conversations" sub="Where people talked about the problem. Open one to read the original discussion." />
            <Conversations evidence={evidence} running={false} />
          </TabsContent>

          <TabsContent value="details" className="mt-5">
            <Details run={run} />
          </TabsContent>
        </Tabs>
      )}

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DeleteDialog id={run.id} name={name} running={run.status === "running"} onDone={() => router.push("/runs")} onCancel={() => setConfirmDelete(false)} />
      </Dialog>
      <Dialog open={more} onOpenChange={setMore}>
        {more && (
          <MorePosts
            run={run}
            onDone={(added) => {
              setRun({
                ...run,
                status: "done",
                abstainReason: undefined,
                posts: [...(run.posts ?? []), ...added],
              });
              setMore(false);
              setTab("content");
            }}
            onCancel={() => setMore(false)}
          />
        )}
      </Dialog>
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="flex items-center">{children}</dd>
    </div>
  );
}

function SectionHead({ title, sub }: { title: string; sub?: string }) {
  return (
    <div>
      <h2 className="font-semibold">{title}</h2>
      {sub && <p className="text-sm text-muted-foreground">{sub}</p>}
    </div>
  );
}

const DOTS_PER_PHASE = 24; // 3 rows of 8

// While a run works, people see where it is in plain terms, not the machinery.
function ProgressCard({ run }: { run: Run }) {
  const { percent, phase, phases, fill } = progressOf(run);
  const p = PHASES[phase];
  return (
    <section className="overflow-hidden rounded-xl border shadow-[0_0_0_5px_rgba(37,99,235,0.07)]" aria-live="polite" aria-busy>
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 font-medium">
            <span className="size-2 animate-dot rounded-full bg-brand" />
            {p.label}
          </div>
          <p className="mt-1 text-sm text-muted-foreground">{p.sub}</p>
        </div>
        <span className="font-data text-xl leading-none font-black text-brand tabular-nums">{percent}%</span>
      </div>
      <div className="grid gap-3 border-t bg-muted/30 px-5 py-4">
        <ol role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Research progress" className="grid grid-cols-4">
          {PHASES.map((ph, i) => {
            const lit = Math.round(fill[i] * DOTS_PER_PHASE);
            return (
              <li key={ph.label} className="grid content-start gap-2">
                <div className="flex items-center" aria-hidden>
                  <div className="grid w-fit shrink-0 grid-cols-8 gap-[3px] sm:gap-1">
                    {Array.from({ length: DOTS_PER_PHASE }, (_, d) => {
                      // Dots fill column by column, so the grid reads left to right like a bar.
                      const order = (d % 8) * 3 + Math.floor(d / 8);
                      const on = order < lit;
                      // Only the next few dots pulse, so the edge of the work reads like a moving front.
                      const pulse = phases[i] === "active" && !on && order < lit + 4;
                      return (
                        <span
                          key={d}
                          className={cn("size-[5px] rounded-full sm:size-1.5", on ? "bg-brand" : pulse ? "animate-dot bg-brand" : "bg-border")}
                          style={
                            pulse
                              ? {
                                  animationDelay: `${(d % 8) * 110 + Math.floor(d / 8) * 70}ms`,
                                }
                              : undefined
                          }
                        />
                      );
                    })}
                  </div>
                  {/* The line to the next phase turns blue once this phase is complete. */}
                  {i < PHASES.length - 1 && (
                    <span className={cn("mx-2 h-0.5 min-w-2 flex-1 rounded-full transition-colors duration-300 sm:mx-3", phases[i] === "done" ? "bg-brand" : "bg-border")} />
                  )}
                </div>
                <span
                  className={cn(
                    "pr-2 text-[11px] leading-tight sm:text-xs",
                    phases[i] === "waiting" ? "text-muted-foreground/60" : phases[i] === "active" ? "font-medium text-foreground" : "text-muted-foreground",
                  )}
                >
                  {ph.label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

// A problem counts as used when at least one post starts from it.
function usedClusters(run: Run) {
  const withPosts = new Set((run.posts ?? []).filter((p) => !p.rejected).map((p) => p.storyId));
  return new Set((run.stories ?? []).filter((s) => withPosts.has(s.id)).map((s) => s.clusterId));
}

function IntentCard({ run, c, ev, posts, focused }: { run: Run; c: Cluster; ev: Map<string, Evidence>; posts: Post[]; focused: boolean }) {
  const [open, setOpen] = useState(false);
  const verified = c.quotes.filter((q) => q.verified);
  const story = run.stories?.find((s) => s.clusterId === c.id);
  const count = story ? posts.filter((p) => p.storyId === story.id).length : 0;
  const check = story?.checks[0];
  const name = run.brief?.name ?? hostname(run.input.productUrl);
  return (
    <article id={`problem-${c.id}`} className={cn("grid scroll-mt-20 gap-4 rounded-xl border p-5 transition-shadow", focused && "ring-2 ring-brand/40")}>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <PlatformStack platforms={c.quotes.map((q) => ev.get(q.evidenceId)?.platform).filter((p): p is Platform => !!p)} />
          {plural(c.people, "person", "people")} raised this
          <ReachLine evidenceIds={c.quotes.map((q) => q.evidenceId)} ev={ev} />
        </span>
        <span className="flex items-center gap-2">
          {check && <ClaimChip verdict={check.verdict} />}
          {count > 0 && <span className="rounded-full bg-brand-soft px-2.5 py-1 font-medium text-brand-ink">{plural(count, "post")}</span>}
        </span>
      </div>
      <div>
        <h3 className="text-lg leading-snug font-semibold tracking-tight">{tidy(c.pain)}</h3>
        <p className="mt-1 text-sm text-muted-foreground">{c.fitReason}</p>
      </div>
      {story && (
        <div className="rounded-xl bg-muted/40 p-4">
          <h4 className="text-xs font-medium text-muted-foreground">A buyer story, as a starting point</h4>
          <dl className="mt-2 grid gap-x-6 gap-y-2 text-sm sm:grid-cols-[120px_minmax(0,1fr)]">
            {(
              [
                ["Who", story.persona],
                ["Situation", story.situation],
                ["What they tried", story.tried],
                ["What broke", story.broke],
                [`With ${name}`, story.resolution],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="contents">
                <dt className="text-muted-foreground">{k}</dt>
                <dd className="leading-relaxed">{tidy(v)}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
      {open && (
        <ul className="grid gap-2.5">
          {verified.map((q, i) => {
            const e = ev.get(q.evidenceId);
            return (
              <li key={i} className="border-l-2 border-brand pl-3">
                <p className="text-sm leading-relaxed">&ldquo;{q.quote}&rdquo;</p>
                {e && (
                  <a href={e.url} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                    <PlatformIcon platform={e.platform} className="size-3" /> {evidenceSource(e)}
                    <TractionText e={e} />
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" onClick={() => setOpen(!open)} className="min-h-9 justify-self-start text-sm font-medium text-brand hover:underline">
        {open ? "Hide what people said" : `Show what people said · ${verified.length}`}
      </button>
    </article>
  );
}

// More posts from the same research. No new searches, so no Olostep credits.
function MorePosts({ run, onDone, onCancel }: { run: Run; onDone: (posts: Post[]) => void; onCancel: () => void }) {
  const [count, setCount] = useState(3);
  const [tones, setTones] = useState<Record<Net, ToneChoice>>(run.input.tones ?? DEFAULT_TONES);
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    try {
      const res = await fetch(`/api/runs/${run.id}/posts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ count, tones }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't write more posts");
      toast.success(`${plural(data.posts.length, "new post")} added`);
      onDone(data.posts);
    } catch (e) {
      toast.error((e as Error).message);
      setBusy(false);
    }
  }
  return (
    <DialogContent className="sm:max-w-lg" onInteractOutside={(e) => busy && e.preventDefault()}>
      <DialogHeader>
        <DialogTitle>More posts from this research</DialogTitle>
        <DialogDescription>Orbio writes new posts from the same buyer problems, with new angles. No new research is needed.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-5">
        <div className="grid gap-2">
          <span className="text-sm font-medium">How many</span>
          <div role="radiogroup" aria-label="How many posts" className="flex flex-wrap gap-1.5">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={count === n}
                disabled={busy}
                onClick={() => setCount(n)}
                className={cn(
                  "grid size-10 place-items-center rounded-full border text-sm tabular-nums transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                  count === n ? "border-brand bg-brand-soft font-medium text-brand-ink" : "text-muted-foreground hover:bg-muted/60",
                )}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
        <div className="grid gap-2">
          <span className="text-sm font-medium">Tone</span>
          <TonePicker value={tones} onChange={setTones} disabled={busy} />
        </div>
        {busy && (
          <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" /> Writing and polishing your posts. This usually takes a minute or two.
          </p>
        )}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button onClick={submit} disabled={busy || !tonesReady(tones)}>
          {busy && <Loader2 className="animate-spin" />} Write {plural(count, "post")}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function Conversations({ evidence, running }: { evidence: Evidence[]; running: boolean }) {
  const [platform, setPlatform] = useState<Platform | "all">("all");
  const [query, setQuery] = useState("");
  const platforms = useMemo(() => [...new Set(evidence.map((e) => e.platform))], [evidence]);
  const [sort, setSort] = useState<"traction" | "found">("traction");
  const shown = evidence
    .filter((e) => (platform === "all" || e.platform === platform) && (!query || `${e.title} ${e.text} ${e.author ?? ""}`.toLowerCase().includes(query.toLowerCase())))
    .map((e) => ({ e, t: traction(e) }))
    .sort((a, b) => (sort === "traction" ? (b.t?.total ?? -1) - (a.t?.total ?? -1) : 0));
  const withNumbers = evidence.filter((e) => traction(e)).length;
  if (!evidence.length) return running ? <Skeleton className="h-40 w-full rounded-xl" /> : <EmptyState icon={<MessagesSquare />} title="No conversations found" />;
  return (
    <div className="grid gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-60">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search" className="pl-8" aria-label="Search conversations" />
        </div>
        <div className="flex flex-wrap gap-1">
          {(["all", ...platforms] as const).map((p) => (
            <Button key={p} size="sm" variant={platform === p ? "secondary" : "ghost"} onClick={() => setPlatform(p)} aria-pressed={platform === p}>
              {p !== "all" && <PlatformIcon platform={p} className="size-3.5" />}
              {p === "all" ? "All" : PLATFORM_LABEL[p]}
              <span className="font-mono text-xs tabular-nums text-muted-foreground">{p === "all" ? evidence.length : evidence.filter((e) => e.platform === p).length}</span>
            </Button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-1 text-xs text-muted-foreground">
          <span className="hidden sm:inline">Sort</span>
          {(["traction", "found"] as const).map((k) => (
            <Button key={k} size="sm" variant={sort === k ? "secondary" : "ghost"} onClick={() => setSort(k)} aria-pressed={sort === k}>
              {k === "traction" ? "Most traction" : "Order found"}
            </Button>
          ))}
        </div>
      </div>
      {withNumbers > 0 && (
        <p className="text-xs text-muted-foreground">
          {withNumbers} of {evidence.length} conversations show likes, replies or votes. The others came from search results without counts.
        </p>
      )}
      {shown.length ? (
        <ul className="divide-y rounded-xl border">
          {shown.map(({ e, t }) => {
            const lines = e.text.split("\n");
            const title = e.platform === "x" ? lines[0] : e.title || hostname(e.url);
            const body = lines.slice(1).join(" ");
            return (
              <li key={e.id}>
                <a href={e.url} target="_blank" rel="noreferrer" className="group flex gap-3 p-4 hover:bg-muted/40">
                  <span className="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full border bg-background">
                    <PlatformIcon platform={e.platform} className="size-3.5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span>{evidenceSource(e)}</span>
                    </div>
                    <div className="mt-0.5 line-clamp-1 font-medium group-hover:underline">{title}</div>
                    {body && <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{body}</p>}
                  </div>
                  {t && (
                    <span className="mt-0.5 hidden shrink-0 flex-col items-end text-right sm:flex" title={t.parts.join(", ")}>
                      <span className="font-data text-base leading-none text-foreground tabular-nums">{compact(t.total)}</span>
                      <span className="mt-1 text-[11px] text-muted-foreground">{t.parts.length === 1 ? t.parts[0].replace(/^[\d.,k]+ /, "") : "reactions"}</span>
                    </span>
                  )}
                  <ExternalLink className="mt-1 size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100" />
                </a>
              </li>
            );
          })}
        </ul>
      ) : (
        <EmptyState title="Nothing matches">Try another word or platform.</EmptyState>
      )}
    </div>
  );
}

// "· 6 conversations · 1.2k reactions" for a buyer problem.
function ReachLine({ evidenceIds, ev }: { evidenceIds: string[]; ev: Map<string, Evidence> }) {
  const { conversations, reactions } = reach(evidenceIds, ev);
  if (!conversations) return null;
  return (
    <span className="-ml-1 tabular-nums">
      · {plural(conversations, "conversation")}
      {reactions > 0 && (
        <>
          {" "}
          · <b className="font-semibold text-foreground">{compact(reactions)}</b> {reactions === 1 ? "reaction" : "reactions"}
        </>
      )}
    </span>
  );
}

function TractionText({ e }: { e: Evidence }) {
  const t = traction(e);
  return t ? <span className="tabular-nums">· {t.parts.join(" · ")}</span> : null;
}

function Details({ run }: { run: Run }) {
  const { phases } = progressOf(run);
  const links = run.input.links ?? [];
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <section className="grid content-start gap-3">
        <SectionHead title="Input" />
        <dl className="grid gap-2 rounded-xl border p-4 text-sm sm:grid-cols-[110px_minmax(0,1fr)]">
          <dt className="text-muted-foreground">Product</dt>
          <dd className="truncate">
            <a href={run.input.productUrl} target="_blank" rel="noreferrer" className="hover:underline">
              {run.input.productUrl}
            </a>
          </dd>
          {run.input.docsUrl && (
            <>
              <dt className="text-muted-foreground">Docs</dt>
              <dd className="truncate">
                <a href={run.input.docsUrl} target="_blank" rel="noreferrer" className="hover:underline">
                  {run.input.docsUrl}
                </a>
              </dd>
            </>
          )}
          <dt className="text-muted-foreground">Buyer</dt>
          <dd>{run.input.buyer}</dd>
          <dt className="text-muted-foreground">Depth</dt>
          <dd>{DEPTHS[run.input.depth ?? "standard"].label}</dd>
          <dt className="text-muted-foreground">Sources</dt>
          <dd>{run.input.sources ? run.input.sources.map((s) => PLATFORM_LABEL[s]).join(", ") : "All sources"}</dd>
          {links.length > 0 && (
            <>
              <dt className="text-muted-foreground">Your sources</dt>
              <dd className="grid gap-1">
                {links.map((l) => (
                  <a key={l} href={l} target="_blank" rel="noreferrer" className="truncate hover:underline" title={LINK_KIND[classifyLink(l)?.kind ?? "page"]}>
                    {l.replace(/^https?:\/\/(www\.)?/, "")}
                  </a>
                ))}
              </dd>
            </>
          )}
          <dt className="text-muted-foreground">Posts asked</dt>
          <dd className="tabular-nums">
            {run.input.postCounts ? `X: ${run.input.postCounts.x} · LinkedIn: ${run.input.postCounts.linkedin}` : (run.input.postCount ?? "One per problem")}
          </dd>
          <dt className="text-muted-foreground">Tone</dt>
          <dd>
            X: {toneLabel(run.input.tones?.x ?? DEFAULT_TONES.x)} · LinkedIn: {toneLabel(run.input.tones?.linkedin ?? DEFAULT_TONES.linkedin)}
          </dd>
        </dl>

        {run.brief && (
          <>
            <div className="mt-4">
              <SectionHead title="Product facts" sub="Quoted from your pages. Posts may only claim these." />
            </div>
            <ul className="divide-y rounded-xl border">
              {run.brief.facts.map((f) => (
                <li key={f.id} className="grid grid-cols-[36px_minmax(0,1fr)] gap-2 p-3 text-sm">
                  <span className="font-mono text-xs text-muted-foreground">{f.id}</span>
                  <div>
                    <div>{f.claim}</div>
                    <a href={f.sourceUrl} target="_blank" rel="noreferrer" className="mt-0.5 block text-xs text-muted-foreground hover:text-foreground">
                      &ldquo;{f.quote}&rdquo;
                    </a>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="grid content-start gap-3">
        <SectionHead title="How this run went" />
        <ol className="rounded-xl border">
          {PHASES.map((ph, i) => (
            <li key={ph.label} className={cn("flex items-center gap-3 p-3 text-sm", i > 0 && "border-t")}>
              <span
                className={cn(
                  "grid size-5 place-items-center rounded-full text-[10px] font-semibold",
                  phases[i] === "done" ? "bg-brand text-white" : "bg-muted text-muted-foreground",
                )}
              >
                {i + 1}
              </span>
              <span className={cn(phases[i] === "done" ? "font-medium" : "text-muted-foreground")}>{ph.label}</span>
            </li>
          ))}
        </ol>
        <p className="text-xs text-muted-foreground" suppressHydrationWarning>
          Started {formatDate(run.createdAt)}, took {duration(run)}.
        </p>
      </section>
    </div>
  );
}

export function DeleteDialog({ id, name, running = false, onDone, onCancel }: { id: string; name: string; running?: boolean; onDone: () => void; onCancel: () => void }) {
  const [busy, setBusy] = useState(false);
  async function remove() {
    setBusy(true);
    const res = await fetch(`/api/runs/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Research deleted");
      onDone();
    } else {
      toast.error((await res.json().catch(() => ({}))).error ?? "Couldn't delete the run");
      setBusy(false);
    }
  }
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Delete this research?</DialogTitle>
        <DialogDescription>
          {running ? "It's still running: this stops it, then " : "This "}permanently deletes the research, its posts and its planner entries for {name}. This can&apos;t be undone.
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button variant="destructive" onClick={remove} disabled={busy}>
          {busy && <Loader2 className="animate-spin" />} Delete research
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
