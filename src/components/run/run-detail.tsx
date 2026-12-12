"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { ExternalLink, FileDown, FileSearch, Loader2, MessagesSquare, MoreHorizontal, RotateCw, Search, ShieldCheck, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { PlatformIcon, PlatformStack } from "@/components/platform-icon";
import { cn } from "@/lib/utils";
import { duration, formatDate, hostname, plural } from "@/lib/format";
import { quoteStats } from "@/lib/stats";
import { DEPTHS, OLOSTEP_ENDPOINTS, PLATFORM_LABEL, STEPS, type Cluster, type Evidence, type Platform, type Post, type Run } from "@/lib/types";
import { EmptyState, Notice, StatusBadge, StepIcon } from "./bits";
import { StoryPost, usePostiz } from "./story-post";
import { OlostepUsageBar } from "./olostep-usage";

const OLOSTEP_PANEL = { title: "What Olostep did", sub: "Completed calls by endpoint and the credits this run used" };

function useRun(id: string, initial: Run | null) {
  const [run, setRun] = useState<Run | null>(initial);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (initial && initial.status !== "running") return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      try {
        const res = await fetch(`/api/runs/${id}`, { cache: "no-store" });
        if (res.ok) {
          const data: Run = await res.json();
          if (stop) return;
          setRun(data);
          if (data.status !== "running") return;
        }
      } catch {}
      if (!stop) timer = setTimeout(tick, 1500);
    };
    tick();
    const clock = setInterval(() => setTick((n) => n + 1), 1000);
    return () => {
      stop = true;
      clearTimeout(timer);
      clearInterval(clock);
    };
  }, [id, initial]);
  return [run, setRun] as const;
}

export function RunDetail({ id, initial }: { id: string; initial: Run | null }) {
  const [run, setRun] = useRun(id, initial);
  const router = useRouter();
  const postiz = usePostiz();
  const [tab, setTab] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!run) {
    return (
      <EmptyState icon={<FileSearch />} title="Run not found" action={<Button asChild variant="outline"><Link href="/runs">Back to runs</Link></Button>}>
        It may have been deleted, or the link is wrong.
      </EmptyState>
    );
  }

  const ev = new Map((run.evidence ?? []).map((e) => [e.id, e]));
  const q = quoteStats(run);
  const stories = run.stories ?? [];
  const evidence = run.evidence ?? [];
  const used = usedClusters(run);
  const current = tab ?? (stories.length || run.status === "running" ? "posts" : run.clusters?.length ? "evidence" : "details");
  const name = run.brief?.name ?? hostname(run.input.productUrl);
  const rerunHref = `/research/new?${new URLSearchParams({
    productUrl: run.input.productUrl,
    docsUrl: run.input.docsUrl ?? "",
    feature: run.input.feature,
    buyer: run.input.buyer,
    depth: run.input.depth ?? "standard",
  })}`;
  const updatePost = (p: Post) => setRun({ ...run, posts: run.posts?.map((x) => (x.storyId === p.storyId ? p : x)) });

  return (
    <div className="grid min-w-0 gap-6">
      <header className="grid gap-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-2xl font-semibold tracking-tight">{name}</h1>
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
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => setConfirmDelete(true)}>
                    <Trash2 /> Delete run
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          )}
        </div>

        <dl className="flex flex-wrap items-center gap-x-6 gap-y-2 rounded-xl border bg-muted/30 px-4 py-3 text-sm">
          <Fact label="Conversations">
            {evidence.length > 0 && <PlatformStack platforms={evidence.map((e) => e.platform)} className="mr-2" />}
            <b className="font-semibold tabular-nums">{evidence.length}</b>
          </Fact>
          <Fact label="Problems used">
            <b className="font-semibold tabular-nums">
              {run.clusters && (run.posts || run.status !== "running") ? `${used.size} of ${run.clusters.length}` : "Pending"}
            </b>
          </Fact>
          <Fact label="Quotes verified">
            <ShieldCheck className="mr-1 size-4 text-brand" />
            <b className="font-semibold tabular-nums">{q.total ? `${q.verified} of ${q.total}` : "Pending"}</b>
          </Fact>
          <span className="ml-auto text-xs text-muted-foreground" suppressHydrationWarning>
            {formatDate(run.createdAt)} · {duration(run)}
          </span>
        </dl>
        <OlostepUsageBar usage={run.olostep} credits={run.credits} running={run.status === "running"} title={OLOSTEP_PANEL.title} sub={OLOSTEP_PANEL.sub} />
      </header>

      {run.status === "running" && <ProgressCard run={run} />}
      {run.status === "failed" && (
        <Notice tone="error" title="The run stopped" action={<Button asChild size="sm" variant="outline"><Link href={rerunHref}>Try again</Link></Button>}>
          {run.error}
        </Notice>
      )}
      {run.abstainReason && (
        <Notice tone="warn" title="No posts this time, on purpose">
          {run.abstainReason}
        </Notice>
      )}

      <Tabs value={current} onValueChange={setTab} className="min-w-0">
        <TabsList>
          <TabsTrigger value="posts">Posts{stories.length ? ` · ${stories.length}` : ""}</TabsTrigger>
          <TabsTrigger value="evidence">Evidence{evidence.length ? ` · ${evidence.length}` : ""}</TabsTrigger>
          <TabsTrigger value="details">Details</TabsTrigger>
        </TabsList>

        <TabsContent value="posts" className="mt-5">
          {stories.length ? (
            <div className="grid gap-6">
              {stories.map((s, i) => (
                <StoryPost
                  key={s.id}
                  n={i + 1}
                  run={run}
                  story={s}
                  post={run.posts?.find((p) => p.storyId === s.id)}
                  cluster={run.clusters?.find((c) => c.id === s.clusterId)}
                  ev={ev}
                  postiz={postiz}
                  onPostChange={updatePost}
                />
              ))}
            </div>
          ) : run.status === "running" ? (
            <div className="grid gap-4" aria-busy>
              <Skeleton className="h-72 w-full rounded-2xl" />
            </div>
          ) : (
            <EmptyState icon={<MessagesSquare />} title="No posts in this run">
              Posts are written only for problems that at least 2 people raised in their own words.
            </EmptyState>
          )}
        </TabsContent>

        <TabsContent value="evidence" className="mt-5 grid gap-10">
          {run.clusters && run.clusters.length > 0 && (
            <section className="grid gap-3">
              <SectionHead title="Problems" sub="Complaints grouped by what hurts. Up to 3 problems raised by 2 or more people become stories." />
              <div className="grid gap-3 md:grid-cols-2">
                {run.clusters.map((c) => (
                  <ProblemCard key={c.id} c={c} ev={ev} used={used.has(c.id)} />
                ))}
              </div>
            </section>
          )}
          <section className="grid gap-3">
            <SectionHead title="Conversations" sub="Everything Olostep found. Open any one to read it where it was said." />
            <Conversations evidence={evidence} running={run.status === "running"} />
          </section>
        </TabsContent>

        <TabsContent value="details" className="mt-5">
          <Details run={run} />
        </TabsContent>
      </Tabs>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DeleteDialog id={run.id} name={name} onDone={() => router.push("/runs")} onCancel={() => setConfirmDelete(false)} />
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

function ProgressCard({ run }: { run: Run }) {
  const done = STEPS.filter((s) => ["done", "skipped"].includes(run.steps[s.id].status)).length;
  const active = STEPS.find((s) => run.steps[s.id].status === "running");
  const last = run.log[run.log.length - 1];
  return (
    <section className="overflow-hidden rounded-2xl border" aria-live="polite">
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 font-medium">
            <span className="size-2 animate-dot rounded-full bg-brand" />
            {active ? active.label : "Starting"}
          </div>
          <p className="mt-1 truncate font-mono text-xs text-muted-foreground">{last?.text ?? "Warming up"}</p>
        </div>
        <span className="font-data text-xl leading-none font-black text-brand tabular-nums">
          {String(Math.min(done + 1, STEPS.length)).padStart(2, "0")}/{String(STEPS.length).padStart(2, "0")}
        </span>
      </div>
      <div className="grid grid-cols-7 gap-2 border-t bg-muted/30 px-5 py-4" role="img" aria-label={`${done} of ${STEPS.length} steps done`}>
        {STEPS.map((s) => {
          const st = run.steps[s.id].status;
          return (
            <div key={s.id} className="grid gap-2">
              <div className="grid w-fit grid-cols-6 gap-[3px]">
                {Array.from({ length: 12 }, (_, i) => (
                  <span
                    key={i}
                    className={cn(
                      "size-[5px] rounded-full sm:size-[6px]",
                      st === "done" || st === "skipped" ? "bg-brand" : st === "running" ? "animate-dot bg-brand" : st === "failed" ? "bg-destructive" : "bg-border",
                    )}
                    style={st === "running" ? { animationDelay: `${(i % 6) * 110 + Math.floor(i / 6) * 70}ms` } : undefined}
                  />
                ))}
              </div>
              <span className={cn("hidden text-[11px] leading-tight sm:block", st === "waiting" ? "text-muted-foreground/60" : "text-muted-foreground")}>{s.label}</span>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// A problem counts as used when one of its stories got posts (a contradicted claim gets none).
function usedClusters(run: Run) {
  const withPosts = new Set((run.posts ?? []).map((p) => p.storyId));
  return new Set((run.stories ?? []).filter((s) => withPosts.has(s.id)).map((s) => s.clusterId));
}

function ProblemCard({ c, ev, used }: { c: Cluster; ev: Map<string, Evidence>; used: boolean }) {
  const [open, setOpen] = useState(false);
  const verified = c.quotes.filter((q) => q.verified);
  return (
    <article className="grid content-start gap-3 rounded-xl border p-4">
      <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-2">
          <PlatformStack platforms={c.quotes.map((q) => ev.get(q.evidenceId)?.platform).filter((p): p is Platform => !!p)} />
          {plural(c.people, "person", "people")}
        </span>
        {used && <span className="rounded-full bg-brand-soft px-2 py-0.5 font-medium text-brand-ink">Used for a post</span>}
      </div>
      <h3 className="leading-snug font-medium">{c.pain}</h3>
      <p className="text-xs text-muted-foreground">{c.fitReason}</p>
      {open && (
        <ul className="grid gap-2.5 border-t pt-3">
          {verified.map((q, i) => {
            const e = ev.get(q.evidenceId);
            return (
              <li key={i} className={cn("border-l-2 pl-3", q.verified ? "border-brand" : "border-border")}>
                <p className={cn("text-sm leading-relaxed", !q.verified && "text-muted-foreground line-through")}>&ldquo;{q.quote}&rdquo;</p>
                {e && (
                  <a href={e.url} target="_blank" rel="noreferrer" className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
                    <PlatformIcon platform={e.platform} className="size-3" /> {e.author ?? PLATFORM_LABEL[e.platform]}
                    
                  </a>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <button type="button" onClick={() => setOpen(!open)} className="justify-self-start text-xs font-medium text-brand hover:underline">
        {open ? "Hide quotes" : `Show ${plural(verified.length, "quote")}`}
      </button>
    </article>
  );
}

function Conversations({ evidence, running }: { evidence: Evidence[]; running: boolean }) {
  const [platform, setPlatform] = useState<Platform | "all">("all");
  const [query, setQuery] = useState("");
  const platforms = useMemo(() => [...new Set(evidence.map((e) => e.platform))], [evidence]);
  const shown = evidence.filter(
    (e) => (platform === "all" || e.platform === platform) && (!query || `${e.title} ${e.text} ${e.author ?? ""}`.toLowerCase().includes(query.toLowerCase())),
  );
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
      </div>
      {shown.length ? (
        <ul className="divide-y rounded-xl border">
          {shown.map((e) => {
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
                      <span>{e.author ?? PLATFORM_LABEL[e.platform]}</span>
                      {e.engagement && <span>· {e.engagement}</span>}
                    </div>
                    <div className="mt-0.5 line-clamp-1 font-medium group-hover:underline">{title}</div>
                    {body && <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{body}</p>}
                  </div>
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

function Details({ run }: { run: Run }) {
  return (
    <div className="grid gap-10 lg:grid-cols-2">
      <section className="grid content-start gap-3">
        <SectionHead title="Input" />
        <dl className="grid gap-2 rounded-xl border p-4 text-sm sm:grid-cols-[110px_minmax(0,1fr)]">
          <dt className="text-muted-foreground">Product</dt>
          <dd className="truncate">
            <a href={run.input.productUrl} target="_blank" rel="noreferrer" className="hover:underline">{run.input.productUrl}</a>
          </dd>
          {run.input.docsUrl && (
            <>
              <dt className="text-muted-foreground">Docs</dt>
              <dd className="truncate">
                <a href={run.input.docsUrl} target="_blank" rel="noreferrer" className="hover:underline">{run.input.docsUrl}</a>
              </dd>
            </>
          )}
          <dt className="text-muted-foreground">Buyer</dt>
          <dd>{run.input.buyer}</dd>
          <dt className="text-muted-foreground">Depth</dt>
          <dd>{DEPTHS[run.input.depth ?? "standard"].label}</dd>
          <dt className="text-muted-foreground">Model</dt>
          <dd>{run.model ?? "Not recorded"}</dd>
          <dt className="text-muted-foreground">Usage</dt>
          <dd className="tabular-nums">
            {run.olostep
              ? `${OLOSTEP_ENDPOINTS.map((e) => `${run.olostep![e.id]} ${run.olostep![e.id] === 1 ? e.one : e.label}`).join(", ")} on Olostep · `
              : ""}
            {run.credits} credits · {(run.tokens.input + run.tokens.output).toLocaleString()} model tokens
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
        <SectionHead title="Steps" />
        <ol className="rounded-xl border">
          {STEPS.map((s, i) => {
            const st = run.steps[s.id];
            const secs = st.startedAt && st.endedAt ? Math.round((st.endedAt - st.startedAt) / 1000) : null;
            return (
              <li key={s.id} className={cn("flex gap-3 p-3", i > 0 && "border-t")}>
                <span className="mt-0.5">
                  <StepIcon status={st.status} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-baseline justify-between gap-2">
                    <span className={cn("text-sm font-medium", st.status === "waiting" && "font-normal text-muted-foreground")}>{s.label}</span>
                    {secs !== null && <span className="font-mono text-xs tabular-nums text-muted-foreground">{secs}s</span>}
                  </div>
                  {st.detail && <div className="mt-0.5 text-xs text-muted-foreground">{st.detail}</div>}
                </div>
              </li>
            );
          })}
        </ol>
        <details className="group rounded-xl border">
          <summary className="cursor-pointer list-none px-4 py-3 text-sm font-medium [&::-webkit-details-marker]:hidden">
            Activity log <span className="font-normal text-muted-foreground">· {run.log.length} lines</span>
          </summary>
          <ol className="max-h-96 overflow-auto border-t p-4 font-mono text-xs leading-relaxed text-muted-foreground">
            {run.log.map((l, i) => (
              <li key={i} className="flex gap-3 py-0.5">
                <span className="shrink-0 tabular-nums text-muted-foreground/60" suppressHydrationWarning>
                  {new Date(l.at).toLocaleTimeString("en-GB")}
                </span>
                <span className="min-w-0 [overflow-wrap:anywhere]">{l.text}</span>
              </li>
            ))}
          </ol>
        </details>
      </section>
    </div>
  );
}

function DeleteDialog({ id, name, onDone, onCancel }: { id: string; name: string; onDone: () => void; onCancel: () => void }) {
  const [busy, setBusy] = useState(false);
  async function remove() {
    setBusy(true);
    const res = await fetch(`/api/runs/${id}`, { method: "DELETE" });
    if (res.ok) {
      toast.success("Run deleted");
      onDone();
    } else {
      toast.error((await res.json().catch(() => ({}))).error ?? "Couldn't delete the run");
      setBusy(false);
    }
  }
  return (
    <DialogContent>
      <DialogHeader>
        <DialogTitle>Delete this run?</DialogTitle>
        <DialogDescription>
          The research, stories and posts for {name} will be removed from this machine. Drafts already in Postiz stay there. This can&apos;t be undone.
        </DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button variant="outline" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button variant="destructive" onClick={remove} disabled={busy}>
          {busy && <Loader2 className="animate-spin" />} Delete run
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}
