"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Bot, Loader2, Plus, X as Close } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { BrandIcon } from "@/components/platform-icon";
import { plural } from "@/lib/format";
import type { PostGroup } from "@/lib/posts";
import type { Net } from "@/lib/types";
import { cn } from "@/lib/utils";

type Settings = { on: boolean; nets: Net[]; days: number[]; times: string[]; tz: string };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const NETS: [Net, string][] = [
  ["x", "X"],
  ["linkedin", "LinkedIn"],
];

// Posts the agent would schedule: on a chosen network and not in the planner at all yet.
const waiting = (groups: PostGroup[], nets: Net[]) => groups.reduce((n, g) => n + g.items.reduce((m, i) => m + nets.filter((net) => i.nets.includes(net) && !i.deliveries[net]).length, 0), 0);

export function AutoScheduleButton({ groups, live, runId = "all" }: { groups: PostGroup[]; live: boolean; runId?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="outline" onClick={() => setOpen(true)} disabled={!groups.length}>
        <Bot /> Auto-schedule
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        {open && <AutoScheduleDialog groups={groups} live={live} initialRun={runId} onDone={() => setOpen(false)} />}
      </Dialog>
    </>
  );
}

function AutoScheduleDialog({ groups, live, initialRun, onDone }: { groups: PostGroup[]; live: boolean; initialRun: string; onDone: () => void }) {
  const router = useRouter();
  const [s, setS] = useState<Settings | null>(null);
  const [runId, setRunId] = useState(groups.some((g) => g.id === initialRun) ? initialRun : "all");
  const scope = runId === "all" ? groups : groups.filter((g) => g.id === runId);
  const [busy, setBusy] = useState<"save" | "run" | null>(null);
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;

  useEffect(() => {
    fetch("/api/auto-schedule")
      .then((r) => r.json())
      .then((d) => setS({ ...d.settings, tz }))
      .catch(() => setS({ on: false, nets: ["x", "linkedin"], days: [1, 2, 3, 4, 5], times: ["09:30", "16:00"], tz }));
  }, [tz]);

  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const count = s ? waiting(scope, s.nets) : 0;
  const ready = !!s && s.nets.length > 0 && s.days.length > 0 && s.times.length > 0;

  async function send(run: boolean) {
    if (!s) return;
    setBusy(run ? "run" : "save");
    try {
      const res = await fetch("/api/auto-schedule", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ settings: s, run, runId }) });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "The agent couldn't run.");
      if (run) {
        const first = data.scheduled.map((x: { publishAt: number }) => x.publishAt).sort()[0];
        if (data.scheduled.length)
          toast.success(`Scheduled ${plural(data.scheduled.length, "post")}`, {
            description: `${live ? "Sent to your Postiz" : "In the Postiz demo"}, starting ${new Date(first).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}.`,
          });
        else toast.info("Every post is already in the planner.");
        if (data.failed.length) toast.error(`${plural(data.failed.length, "post")} couldn't be scheduled`, { description: data.failed[0] });
      } else toast.success(s.on ? "Saved. New posts will be scheduled when research finishes." : "Settings saved.");
      router.refresh();
      onDone();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <DialogContent className="sm:max-w-lg">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Bot className="size-5 text-brand" /> Auto-schedule agent
        </DialogTitle>
        <DialogDescription>
          Puts posts that aren&apos;t in the planner yet into your next free time slots. It alternates between products and never doubles up a slot.
        </DialogDescription>
      </DialogHeader>
      {!s ? (
        <Skeleton className="h-64 w-full rounded-xl" />
      ) : (
        <div className="grid gap-5">
          <div className="grid gap-2">
            <label htmlFor="auto-research" className="text-sm font-medium">
              Research
            </label>
            <Select value={runId} onValueChange={setRunId}>
              <SelectTrigger id="auto-research" className="h-auto min-h-10 w-full py-2 text-left">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All research ({plural(groups.length, "run")})</SelectItem>
                {groups.map((g) => (
                  <SelectItem key={g.id} value={g.id}>
                    <span className="block max-w-[22rem] truncate">
                      {g.product}: {g.feature}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Networks</legend>
            <div className="flex flex-wrap gap-2">
              {NETS.map(([n, label]) => (
                <Chip key={n} on={s.nets.includes(n)} onClick={() => setS({ ...s, nets: toggle(s.nets, n) })}>
                  <BrandIcon id={n} className="size-3.5" /> {label}
                </Chip>
              ))}
            </div>
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Days</legend>
            <div className="flex flex-wrap gap-1.5">
              {DAYS.map((d, i) => (
                <Chip key={d} on={s.days.includes(i)} onClick={() => setS({ ...s, days: toggle(s.days, i) })} className="min-w-12 justify-center">
                  {d}
                </Chip>
              ))}
            </div>
          </fieldset>
          <fieldset className="grid gap-2">
            <legend className="mb-2 text-sm font-medium">Times</legend>
            <div className="flex flex-wrap items-center gap-2">
              {s.times.map((t, i) => (
                <span key={i} className="inline-flex items-center gap-1 rounded-lg border pr-1">
                  <Input
                    type="time"
                    value={t}
                    onChange={(e) => setS({ ...s, times: s.times.map((x, j) => (j === i ? e.target.value : x)) })}
                    className="h-9 w-28 border-0 shadow-none focus-visible:ring-0"
                    aria-label={`Posting time ${i + 1}`}
                  />
                  <button
                    type="button"
                    onClick={() => setS({ ...s, times: s.times.filter((_, j) => j !== i) })}
                    className="grid size-7 place-items-center rounded-md text-muted-foreground hover:bg-muted hover:text-foreground"
                    aria-label={`Remove ${t}`}
                  >
                    <Close className="size-3.5" />
                  </button>
                </span>
              ))}
              {s.times.length < 4 && (
                <Button type="button" variant="ghost" size="sm" onClick={() => setS({ ...s, times: [...s.times, "12:00"] })}>
                  <Plus /> Add time
                </Button>
              )}
            </div>
            <p className="text-xs text-muted-foreground">In your time zone, {tz}.</p>
          </fieldset>
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border p-3">
            <input type="checkbox" checked={s.on} onChange={(e) => setS({ ...s, on: e.target.checked })} className="mt-0.5 size-4 accent-[var(--color-brand)]" />
            <span className="text-sm">
              <span className="block font-medium">Keep the agent on</span>
              <span className="text-muted-foreground">Schedule new posts by itself whenever any research run finishes.</span>
            </span>
          </label>
          <p className="rounded-lg bg-muted/50 px-3 py-2 text-sm tabular-nums">
            {count ? (
              <>
                <b className="font-semibold">{plural(count, "post")}</b> {count === 1 ? "isn't" : "aren't"} in the planner yet.{" "}
                {live ? "They'll go to your own Postiz." : "They'll go to the Postiz demo. Nothing is published."}
              </>
            ) : (
              "Every post is already in the planner."
            )}
          </p>
        </div>
      )}
      <DialogFooter>
        <Button variant="outline" onClick={() => send(false)} disabled={!ready || !!busy}>
          {busy === "save" && <Loader2 className="animate-spin" />} Save settings
        </Button>
        <Button onClick={() => send(true)} disabled={!ready || !count || !!busy}>
          {busy === "run" && <Loader2 className="animate-spin" />} {count ? `Schedule ${plural(count, "post")}` : "Schedule posts"}
        </Button>
      </DialogFooter>
    </DialogContent>
  );
}

function Chip({ on, onClick, children, className }: { on: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
        on ? "border-brand bg-brand-soft font-medium text-brand-ink" : "text-muted-foreground hover:text-foreground",
        className,
      )}
    >
      {children}
    </button>
  );
}
