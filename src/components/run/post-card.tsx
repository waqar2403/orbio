"use client";

import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { ArrowUpRight, Check, ChevronDown, Copy, ExternalLink, Loader2, Pencil, ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { BrandIcon, PlatformIcon, PlatformStack } from "@/components/platform-icon";
import { cn } from "@/lib/utils";
import { cleanQuote, compact, evidenceSource, plural, reach, tidy, traction, X_LIMIT, xLength } from "@/lib/format";
import { deliveryFor } from "@/lib/postiz";
import { postNets, ANGLES, postKey, type Evidence, type Net, type Post, type Run } from "@/lib/types";
import { PostizMenu } from "../postiz-menu";
import { MediaPanel } from "./media-panel";

// One post: the text for X and LinkedIn, its media, and the buyer problem it starts from.
export function PostCard(props: { n: number; run: Run; post: Post; ev: Map<string, Evidence>; onPostChange: (p: Post) => void; onShowIntent: (clusterId: string) => void }) {
  const { n, run, post, ev, onPostChange, onShowIntent } = props;
  const params = useSearchParams();
  const nets = postNets(post);
  const [net, setNet] = useState<Net>(() => {
    const asked: Net = params.get("network") === "linkedin" ? "linkedin" : "x";
    return nets.includes(asked) ? asked : nets[0];
  });
  const story = run.stories?.find((s) => s.id === post.storyId);
  const cluster = run.clusters?.find((c) => c.id === story?.clusterId);
  const check = story?.checks[0];
  const quotes = (cluster?.quotes ?? []).filter((q) => q.verified);
  const platforms = quotes.map((q) => ev.get(q.evidenceId)?.platform).filter((p): p is NonNullable<typeof p> => !!p);
  const angle = ANGLES[post.angle ?? "story"];
  // The quote on the post's image leads the evidence list.
  const ordered = [...quotes].sort((a, b) => Number(cleanQuote(b.quote) === cleanQuote(post.cardQuote)) - Number(cleanQuote(a.quote) === cleanQuote(post.cardQuote)));

  return (
    <article id={`post-${postKey(post)}`} className="scroll-mt-20 overflow-hidden rounded-xl border bg-card shadow-[0_1px_2px_rgba(3,7,18,0.04)]">
      <header className="grid grid-cols-1 gap-1.5 px-5 pt-5 sm:px-6">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-medium text-brand">Post {n}</span>
          <span className="rounded-full bg-muted px-2 py-0.5 font-medium text-muted-foreground">{angle.label}</span>
        </div>
        <h3 className="text-lg leading-7 font-semibold tracking-tight">{post.cardHeadline}</h3>
        {cluster && (
          <button
            type="button"
            onClick={() => onShowIntent(cluster.id)}
            className="group inline-flex max-w-full items-center gap-2 justify-self-start rounded-md text-left text-sm text-muted-foreground hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
          >
            {platforms.length > 0 && <PlatformStack platforms={platforms} />}
            <span className="line-clamp-2 min-w-0 sm:line-clamp-1">
              Based on: {tidy(cluster.pain)} · {plural(cluster.people, "person", "people")}
              {(() => {
                const r = reach(quotes.map((q) => q.evidenceId), ev);
                return r.reactions > 0 ? ` · ${compact(r.reactions)} ${r.reactions === 1 ? "reaction" : "reactions"}` : "";
              })()}
            </span>
            <ArrowUpRight className="size-3.5 shrink-0 opacity-60 group-hover:opacity-100" />
          </button>
        )}
      </header>

      <div className="grid grid-cols-1 gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
        <PostEditor run={run} post={post} net={net} setNet={setNet} onPostChange={onPostChange} />
        <div className="grid min-w-0 grid-cols-1 content-start gap-5">
          <MediaPanel run={run} post={post} onPostChange={onPostChange} />
        </div>
      </div>

      <details className="group border-t">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 px-5 text-sm text-muted-foreground hover:text-foreground sm:px-6 [&::-webkit-details-marker]:hidden">
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
          The evidence behind this post, and where to share it
        </summary>
        <div className="grid grid-cols-1 gap-8 border-t bg-muted/30 px-5 py-6 sm:px-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <section aria-label="What people said" className="grid content-start gap-2.5">
            <h5 className="text-xs font-medium text-muted-foreground">What people said</h5>
            {ordered.slice(0, 2).map((q, i) => (
              <QuoteLine key={i} quote={q.quote} e={ev.get(q.evidenceId)} />
            ))}
            {ordered.length > 2 && <MoreQuotes quotes={ordered.slice(2)} ev={ev} />}
          </section>
          <div className="grid content-start gap-6 text-sm">
            {check && (
              <div>
                <div className="flex items-center gap-2">
                  <h5 className="text-xs font-medium text-muted-foreground">Key claim</h5>
                  <ClaimChip verdict={check.verdict} />
                </div>
                <p className="mt-1.5">{check.claim}</p>
                <ul className="mt-2 grid gap-0.5">
                  {check.sources.slice(0, 3).map((u) => (
                    <li key={u} className="truncate">
                      <a href={u} target="_blank" rel="noreferrer" className="text-xs text-muted-foreground hover:text-foreground">
                        {u.replace(/^https?:\/\/(www\.)?/, "")}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {post.where.length > 0 && (
              <div>
                <h5 className="text-xs font-medium text-muted-foreground">Where to share</h5>
                <ul className="mt-1.5 grid gap-2">
                  {post.where.map((w, i) => (
                    <li key={i}>
                      <span className="font-medium">{w.place}</span>
                      <span className="text-muted-foreground"> · {w.reason}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <div>
              <h5 className="text-xs font-medium text-muted-foreground">Tracked link</h5>
              <button
                type="button"
                onClick={() => copyText(post.link, "Link")}
                className="mt-1.5 w-full rounded-md border bg-background p-2 text-left font-mono text-xs break-all text-muted-foreground hover:text-foreground"
              >
                {post.link}
              </button>
            </div>
          </div>
        </div>
      </details>
    </article>
  );
}

function copyText(text: string, what: string) {
  navigator.clipboard.writeText(text).then(
    () => toast.success(`${what} copied`),
    () => toast.error("Couldn't copy to the clipboard"),
  );
}

export function ClaimChip({ verdict }: { verdict: "supported" | "unclear" | "contradicted" }) {
  const map = {
    supported: { Icon: ShieldCheck, label: "Claim supported", cls: "bg-brand-soft text-brand-ink" },
    unclear: { Icon: ShieldQuestion, label: "Claim unclear", cls: "bg-warn/10 text-warn" },
    contradicted: { Icon: ShieldAlert, label: "Claim contradicted", cls: "bg-destructive/10 text-destructive" },
  }[verdict];
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", map.cls)}>
      <map.Icon className="size-3.5" /> {map.label}
    </span>
  );
}

function QuoteLine({ quote, e }: { quote: string; e?: Evidence }) {
  return (
    <blockquote className="border-l-2 border-brand pl-3">
      <p className="text-sm leading-relaxed">&ldquo;{cleanQuote(quote)}&rdquo;</p>
      {e && (
        <a href={e.url} target="_blank" rel="noreferrer" className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground">
          <PlatformIcon platform={e.platform} className="size-3" />
          {evidenceSource(e)}
          {traction(e) && <span className="tabular-nums">· {traction(e)!.parts.join(" · ")}</span>}
          <ExternalLink className="size-3" />
        </a>
      )}
    </blockquote>
  );
}

function MoreQuotes({ quotes, ev }: { quotes: { quote: string; evidenceId: string }[]; ev: Map<string, Evidence> }) {
  const [open, setOpen] = useState(false);
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="justify-self-start text-xs font-medium text-brand hover:underline">
        Show {plural(quotes.length, "more quote")}
      </button>
    );
  return (
    <>
      {quotes.map((q, i) => (
        <QuoteLine key={i} quote={q.quote} e={ev.get(q.evidenceId)} />
      ))}
    </>
  );
}

function PostEditor({
  run,
  post,
  net,
  setNet,
  onPostChange,
}: {
  run: Run;
  post: Post;
  net: Net;
  setNet: (n: Net) => void;
  onPostChange: (p: Post) => void;
}) {
  const value = net === "x" ? post.x : post.linkedin;
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const shown = editing ? draft : value;
  const tooLong = net === "x" ? xLength(shown) > X_LIMIT : shown.length > 3000;

  useEffect(() => {
    if (editing) ref.current?.focus();
  }, [editing]);

  function switchTo(n: Net) {
    if (editing) return;
    setNet(n);
  }

  async function save() {
    if (draft.trim() === value.trim()) return setEditing(false);
    setBusy(true);
    try {
      const res = await fetch(`/api/runs/${run.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId: postKey(post), [net]: draft }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't save");
      onPostChange(data.post);
      setEditing(false);
      toast.success("Saved");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="grid min-w-0 grid-cols-1 content-start gap-3" aria-label="Post">
      <div className="flex items-center justify-between gap-3">
        <div role="tablist" aria-label="Network" className="inline-flex rounded-full border bg-muted/60 p-0.5">
          {postNets(post).map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={net === k}
              disabled={editing && net !== k}
              onClick={() => switchTo(k)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none disabled:opacity-40",
                net === k ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <BrandIcon id={k} className="size-3.5" />
              {k === "x" ? "X" : "LinkedIn"}
            </button>
          ))}
        </div>
        <span className={cn("font-mono text-xs tabular-nums", tooLong ? "text-destructive" : "text-muted-foreground")} title={net === "x" ? "Links count as 23 characters on X" : undefined}>
          {net === "x" ? `${xLength(shown)}/${X_LIMIT}` : `${shown.trim().split(/\s+/).filter(Boolean).length} words`}
        </span>
      </div>

      {editing ? (
        <Textarea
          ref={ref}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setEditing(false);
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) save();
          }}
          rows={net === "x" ? 6 : 13}
          aria-invalid={tooLong || undefined}
          disabled={busy}
          className="text-[15px] leading-relaxed"
        />
      ) : (
        <div className="rounded-xl border bg-background p-4 text-[15px] leading-relaxed">
          <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{value}</p>
          <p className="mt-3 truncate font-mono text-xs text-brand">{post.link}</p>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {editing ? (
          <>
            <Button size="sm" onClick={save} disabled={busy || tooLong || !draft.trim()}>
              {busy ? <Loader2 className="animate-spin" /> : <Check />} Save
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)} disabled={busy}>
              Cancel
            </Button>
            <span className="ml-auto text-xs text-muted-foreground">⌘ Enter saves · Esc cancels</span>
          </>
        ) : (
          <>
            <Button size="sm" variant="outline" onClick={() => copyText(`${value}\n\n${post.link}`, net === "x" ? "X post" : "LinkedIn post")}>
              <Copy /> Copy
            </Button>
            {run.status !== "running" && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setDraft(value);
                  setEditing(true);
                }}
              >
                <Pencil /> Edit
              </Button>
            )}
            <div className="ml-auto">
              <PostizMenu
                key={net}
                runId={run.id}
                postId={postKey(post)}
                net={net}
                media={post.media}
                entry={deliveryFor(run, postKey(post), net)}
                disabled={!!post.rejected || run.status === "running"}
              />
            </div>
          </>
        )}
      </div>
    </section>
  );
}
