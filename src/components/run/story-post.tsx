"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { CalendarClock, Check, ChevronDown, Copy, ExternalLink, Loader2, Pencil, Send, ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { BrandIcon, PlatformIcon, PlatformStack } from "@/components/platform-icon";
import { cn } from "@/lib/utils";
import { cleanQuote, hostname, plural, tidy, X_LIMIT, xLength } from "@/lib/format";
import { MediaPanel } from "./media-panel";

// What Postiz attaches, matching api/postiz (the quote image when nothing was chosen).
const MEDIA_NAME: Record<MediaKind, string> = { quote: "quote image", proof: "proof image", carousel: "carousel", video: "video" };
import { PLATFORM_LABEL, type Cluster, type Evidence, type MediaKind, type Post, type Run, type Story } from "@/lib/types";

export type Channel = { id: string; name: string; identifier: string };
export type PostizState = { configured: boolean; integrations: Channel[]; error?: string } | null;

export function usePostiz(): PostizState {
  const [state, setState] = useState<PostizState>(null);
  useEffect(() => {
    let live = true;
    fetch("/api/postiz")
      .then((r) => r.json())
      .then((d) => live && setState(d))
      .catch(() => live && setState({ configured: false, integrations: [] }));
    return () => {
      live = false;
    };
  }, []);
  return state;
}

type Net = "x" | "linkedin";

export function StoryPost(props: {
  n: number;
  run: Run;
  story: Story;
  post?: Post;
  cluster?: Cluster;
  ev: Map<string, Evidence>;
  postiz: PostizState;
  onPostChange: (p: Post) => void;
}) {
  const { n, run, story, post, cluster, ev, postiz, onPostChange } = props;
  const [net, setNet] = useState<Net>("x");
  const check = story.checks[0];
  const quotes = (cluster?.quotes ?? []).filter((q) => q.verified);
  const platforms = quotes.map((q) => ev.get(q.evidenceId)?.platform).filter((p): p is NonNullable<typeof p> => !!p);
  const name = run.brief?.name ?? hostname(run.input.productUrl);

  return (
    <article className="overflow-hidden rounded-2xl border bg-card shadow-[0_1px_2px_rgba(3,7,18,0.04)]">
      <header className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 sm:px-6">
        <div className="flex min-w-0">
          <div className="min-w-0">
            <div className="text-xs font-medium text-brand">Story {n}</div>
            <h3 className="mt-0.5 text-lg leading-7 font-semibold tracking-tight">{story.title}</h3>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
              {platforms.length > 0 && <PlatformStack platforms={platforms} />}
              {cluster && <span>{plural(cluster.people, "person", "people")} raised this</span>}
            </div>
          </div>
        </div>
        {check && <ClaimChip verdict={check.verdict} />}
      </header>

      {post?.rejected && (
        <div className="mx-5 mt-4 rounded-lg border border-warn/30 bg-warn/5 px-3 py-2 text-sm sm:mx-6">
          <span className="font-medium">Held back:</span> <span className="text-muted-foreground">{post.rejected}</span>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 p-5 sm:p-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
        <div className="grid min-w-0 grid-cols-1 content-start gap-6">
          {post ? (
            <PostEditor run={run} post={post} net={net} setNet={setNet} postiz={postiz} onPostChange={onPostChange} />
          ) : (
            <p className="text-sm text-muted-foreground">No post for this story.</p>
          )}
          <section aria-label="What people said" className="grid gap-2.5 border-t pt-5">
            <h4 className="text-xs font-medium text-muted-foreground">What people said</h4>
            {quotes.slice(0, 2).map((q, i) => (
              <QuoteLine key={i} quote={q.quote} e={ev.get(q.evidenceId)} />
            ))}
            {quotes.length > 2 && <MoreQuotes quotes={quotes.slice(2)} ev={ev} />}
          </section>
        </div>
        <div className="grid min-w-0 grid-cols-1 content-start gap-5">
          {post && <MediaPanel run={run} post={post} onPostChange={onPostChange} />}
        </div>
      </div>

      <details className="group border-t">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-5 py-3 text-sm text-muted-foreground hover:text-foreground sm:px-6 [&::-webkit-details-marker]:hidden">
          <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
          Story details, claim check and where to share
        </summary>
        <div className="grid grid-cols-1 gap-8 border-t bg-muted/30 px-5 py-6 sm:px-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <dl className="grid content-start gap-x-6 gap-y-3 text-sm sm:grid-cols-[120px_minmax(0,1fr)]">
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
          <div className="grid content-start gap-6 text-sm">
            {check && (
              <div>
                <h5 className="text-xs font-medium text-muted-foreground">Key claim, checked with Olostep Answers</h5>
                <p className="mt-1.5">{check.claim}</p>
                {check.note && <p className="mt-1 text-muted-foreground">{check.note}</p>}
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
            {post && post.where.length > 0 && (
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
            {post && (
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
            )}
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

function ClaimChip({ verdict }: { verdict: "supported" | "unclear" | "contradicted" }) {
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
          {e.author ?? PLATFORM_LABEL[e.platform]}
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
  postiz,
  onPostChange,
}: {
  run: Run;
  post: Post;
  net: Net;
  setNet: (n: Net) => void;
  postiz: PostizState;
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
        body: JSON.stringify({ storyId: post.storyId, [net]: draft }),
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
          {(["x", "linkedin"] as const).map((k) => (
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
              <SendMenu run={run} post={post} net={net} postiz={postiz} />
            </div>
          </>
        )}
      </div>
    </section>
  );
}

const tooSoon = (local: string) => new Date(local).getTime() < Date.now() + 60_000;
function tomorrowTen() {
  const d = new Date(Date.now() + 24 * 3600_000);
  const pad = (x: number) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T10:00`;
}

function SendMenu({ run, post, net, postiz }: { run: Run; post: Post; net: Net; postiz: PostizState }) {
  const [busy, setBusy] = useState(false);
  const [dialog, setDialog] = useState(false);
  const [when, setWhen] = useState(tomorrowTen);
  const [sent, setSent] = useState<Record<string, string>>(() =>
    Object.fromEntries(
      Object.entries(run.postiz ?? {})
        .filter(([k]) => k.startsWith(`${post.storyId}:`))
        .map(([k, v]) => [k.split(":")[1], v.status]),
    ),
  );
  const channels = (postiz?.integrations ?? []).filter((c) => (net === "x" ? c.identifier === "x" : c.identifier.startsWith("linkedin")));
  const channel = channels[0];
  const done = channel && sent[channel.id];

  async function send(type: "draft" | "schedule") {
    if (!channel) return;
    if (type === "schedule" && tooSoon(when)) return toast.error("Pick a time in the future");
    setBusy(true);
    try {
      const res = await fetch("/api/postiz", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ runId: run.id, storyId: post.storyId, integrationId: channel.id, type, date: type === "schedule" ? new Date(when).toISOString() : undefined }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Postiz didn't accept the post");
      setSent((s) => ({ ...s, [channel.id]: data.status }));
      setDialog(false);
      toast.success(`${data.status} in Postiz`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (done)
    return (
      <span className="inline-flex items-center gap-1.5 text-sm text-brand">
        <Check className="size-4" /> {done}
      </span>
    );

  const label = net === "x" ? "X" : "LinkedIn";
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" disabled={busy || !!post.rejected}>
            {busy ? <Loader2 className="animate-spin" /> : <Send />} Send <ChevronDown className="opacity-70" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          {!postiz ? (
            <DropdownMenuLabel className="font-normal text-muted-foreground">Checking Postiz…</DropdownMenuLabel>
          ) : !postiz.configured ? (
            <>
              <DropdownMenuLabel className="font-normal text-muted-foreground">Postiz isn&apos;t connected yet.</DropdownMenuLabel>
              <DropdownMenuItem asChild>
                <Link href="/settings">Connect Postiz in Settings</Link>
              </DropdownMenuItem>
            </>
          ) : !channel ? (
            <DropdownMenuLabel className="font-normal text-muted-foreground">Connect a {label} account in Postiz first.</DropdownMenuLabel>
          ) : (
            <>
              <DropdownMenuLabel className="flex items-center gap-2 font-normal text-muted-foreground">
                <BrandIcon id={net} className="size-3.5" /> {channel.name}
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => send("draft")}>
                <Send /> Save as draft in Postiz
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => setDialog(true)}>
                <CalendarClock /> Schedule…
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => copyText(`${net === "x" ? post.x : post.linkedin}\n\n${post.link}`, `${label} post`)}>
            <Copy /> Copy and post it yourself
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={dialog} onOpenChange={setDialog}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Schedule on {label}</DialogTitle>
            <DialogDescription>
              Postiz publishes it to {channel?.name} at this time, with the {MEDIA_NAME[post.media?.kind ?? "quote"]}.
            </DialogDescription>
          </DialogHeader>
          <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} aria-label="Publish time" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialog(false)} disabled={busy}>
              Cancel
            </Button>
            <Button onClick={() => send("schedule")} disabled={busy}>
              {busy && <Loader2 className="animate-spin" />} Schedule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
