"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { use, useEffect, useState } from "react";
import { browser } from "react-dom";
import { CalendarClock, ChevronRight, GripVertical, Loader2, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { BrandIcon } from "@/components/platform-icon";
import { NetToggle, PostBody } from "@/components/post-preview";
import { ResearchSelector } from "@/components/ready-posts";
import { AutoScheduleButton } from "@/components/auto-schedule";
import { localDate, PostizMenu, updatePlanner, useDeliveryClock } from "@/components/postiz-menu";
import { PlannerCalendar, dayLabel, dragPost, sameDay, timeLabel, type CalendarEntry } from "./planner-calendar";
import { formatDate, postHref } from "@/lib/format";
import { channels, deliveryStatus } from "@/lib/postiz";
import type { PostGroup, PostItem } from "@/lib/posts";
import type { DemoDelivery, Net } from "@/lib/types";

const networks = ["x", "linkedin"] as const;
const available = (item: PostItem, net: Net) => item.nets.includes(net) && (!item.deliveries[net] || item.deliveries[net].status === "draft");
type Selection = { item: PostItem; net: Net };
type Panel = { day: Date } | { selection: Selection; when?: number };

function suggestedTime(day?: Date, hour?: number, previous?: number) {
  const date = new Date(day ?? previous ?? Date.now());
  const before = previous && new Date(previous);
  if (!day && !previous) date.setDate(date.getDate() + 1);
  date.setHours(hour ?? (before ? before.getHours() : 10), hour === undefined && before ? before.getMinutes() : 0, 0, 0);
  if (date.getTime() <= Date.now()) {
    const next = new Date();
    next.setHours(next.getHours() + 1, 0, 0, 0);
    return next.getTime();
  }
  return date.getTime();
}

export function Planner({ groups, live = [] }: { groups: PostGroup[]; live?: string[] }) {
  // Calendar dates and the schedule input both use the browser's local time.
  use(browser("The calendar needs the viewer’s time zone."));
  const router = useRouter();
  const [today, setToday] = useState(() => new Date());
  const params = useSearchParams();
  const [runId, setRunId] = useState(params.get("run") ?? "all");
  const [net, setNet] = useState<Net>(params.get("network") === "linkedin" ? "linkedin" : "x");
  const [cursor, setCursor] = useState(() => {
    const run = groups.find((g) => g.id === runId);
    const entry = run?.items.find((i) => i.postId === params.get("post"))?.deliveries[net];
    return entry ? new Date(entry.publishAt ?? entry.at) : today;
  });
  const defaultDay = cursor > today && !sameDay(cursor, today) ? cursor : undefined;
  const [panel, setPanel] = useState<Panel | null>(null);
  const selected = groups.find((g) => g.id === runId) ?? (groups.length === 1 ? groups[0] : undefined);
  const visible = selected ? [selected] : groups;
  const items = visible.flatMap((g) => g.items);
  const clock = useDeliveryClock(items.flatMap((i) => networks.map((n) => i.deliveries[n]?.publishAt)));
  const now = Math.max(clock, today.getTime());
  const events: CalendarEntry[] = [];
  for (const item of items) {
    for (const network of networks) {
      const entry = item.deliveries[network];
      if (!entry || entry.status === "draft") continue;
      events.push({ item, entry, date: new Date(entry.publishAt ?? entry.at), published: deliveryStatus(entry, now) === "published" });
    }
  }
  events.sort((a, b) => a.date.getTime() - b.date.getTime());
  const hasChoices = items.some((i) => networks.some((n) => available(i, n)));

  useEffect(() => {
    const timer = setInterval(() => setToday(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);

  function schedule(day: Date | undefined = defaultDay, hour?: number, dropped?: string) {
    const network = dropped ? networks.find((n) => dropped.endsWith(":" + n)) :
      items.some((i) => available(i, net)) ? net : networks.find((n) => items.some((i) => available(i, n)));
    if (!network) return toast.info(groups.length ? "There are no unscheduled posts in this view." : "Start a research run to create posts first.");
    const item = items.find((i) => dropped ? dropped === i.key + ":" + network : available(i, network));
    if (!item) return;
    setPanel({ selection: { item, net: network }, when: suggestedTime(day, hour, item.deliveries[network]?.publishAt) });
  }

  function open(event: CalendarEntry) {
    setPanel({ selection: { item: event.item, net: event.entry.net } });
  }

  function changed(entry?: DemoDelivery) {
    setPanel(null);
    if (entry) {
      setNet(entry.net);
      if (entry.status !== "draft") setCursor(new Date(entry.publishAt ?? entry.at));
    }
  }

  return (
    <div className="grid min-w-0 grid-cols-1 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <h1 className="text-[28px] leading-tight font-medium tracking-[-0.025em]">Planner</h1>
          <span className="inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium" title={live.length ? live.join(", ") : undefined}>
            <BrandIcon id="postiz" className="size-3.5" /> {live.length ? "Your Postiz" : "Postiz demo"}
          </span>
        </div>
        {groups.length ? (
          <div className="flex flex-wrap gap-2">
            <AutoScheduleButton groups={groups} live={live.length > 0} runId={selected?.id} />
            <Button onClick={() => schedule()} disabled={!hasChoices}><Plus /> Schedule post</Button>
          </div>
        ) : <Button asChild><Link href="/research/new"><Plus /> New research</Link></Button>}
      </div>
      {!!groups.length && <ResearchSelector groups={groups} value={selected?.id ?? "all"} onChange={setRunId} includeAll />}
      <div className="grid min-w-0 grid-cols-1 items-start gap-6 xl:grid-cols-[minmax(0,1fr)_17rem]">
        <PlannerCalendar cursor={cursor} today={today} events={events} navigate={setCursor} open={open}
          showDay={(day) => setPanel({ day })} schedule={schedule} />
        <Unscheduled groups={visible} net={net} onNet={setNet}
          choose={(item) => setPanel({ selection: { item, net }, when: suggestedTime(defaultDay) })} />
      </div>

      <Dialog open={panel !== null} onOpenChange={(open) => { if (!open) setPanel(null); }}>
        {panel && "day" in panel && (
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>{dayLabel(panel.day)}</DialogTitle>
              <DialogDescription>Posting times in {Intl.DateTimeFormat().resolvedOptions().timeZone}</DialogDescription>
            </DialogHeader>
            <div className="grid max-h-[55vh] grid-cols-1 gap-1 overflow-y-auto">
              {events.filter((event) => sameDay(event.date, panel.day)).map((event) => (
                <button key={event.item.key + event.entry.net} onClick={() => open(event)}
                  className="flex items-center gap-3 rounded-xl p-2 text-left hover:bg-muted">
                  <span className="text-xs tabular-nums">{timeLabel(event.date)}</span>
                  <BrandIcon id={event.entry.net} title={channels[event.entry.net].name} />
                  <span className="grid min-w-0 flex-1">
                    <span className="truncate font-medium">{event.item.storyTitle}</span>
                    <span className="truncate text-xs text-muted-foreground">{event.item.product} · {event.published ? "Published" : "Scheduled"}</span>
                  </span>
                  <ChevronRight className="size-4" />
                </button>
              ))}
              {!events.some((event) => sameDay(event.date, panel.day)) && <p className="text-muted-foreground">No posts on this day.</p>}
            </div>
            {hasChoices && (panel.day >= today || sameDay(panel.day, today)) && (
              <DialogFooter><Button onClick={() => schedule(panel.day)}><Plus /> Schedule post</Button></DialogFooter>
            )}
          </DialogContent>
        )}
        {panel && "selection" in panel && (
          <PostDialog selection={panel.selection} when={panel.when} groups={visible} now={now}
            onChange={changed} onSave={(entry) => { changed(entry); router.refresh(); }} />
        )}
      </Dialog>
    </div>
  );
}

function Unscheduled({ groups, net, onNet, choose }: {
  groups: PostGroup[]; net: Net; onNet: (net: Net) => void; choose: (item: PostItem) => void;
}) {
  const ready = groups.map((group) => ({ ...group, items: group.items.filter((i) => available(i, net)) })).filter((g) => g.items.length);
  const count = ready.reduce((sum, group) => sum + group.items.length, 0);
  return (
    <aside aria-label="Unscheduled" className="grid min-w-0 grid-cols-1 content-start gap-4 rounded-xl border bg-card p-4">
      <div>
        <h2 className="flex items-center gap-2 font-semibold tracking-tight">
          Unscheduled <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-muted-foreground">{count}</span>
        </h2>
        {!!groups.length && <p className="mt-1 text-xs leading-5 text-muted-foreground">Choose a post or drag it onto a date.</p>}
      </div>
      <NetToggle value={net} onChange={onNet} />
      <div className="grid min-w-0 grid-cols-1 gap-4 xl:max-h-[min(53vh,520px)] xl:overflow-y-auto">
        {ready.map((g) => (
          <section key={g.id} className="grid grid-cols-1 gap-2">
            <Link href={`/runs/${g.id}`} title={g.feature} className="flex min-w-0 items-center gap-1 text-xs font-semibold text-muted-foreground hover:text-brand">
              <span className="truncate">{g.product}</span>
              {ready.some((other) => other.product === g.product && other.id !== g.id) && (
                <span className="shrink-0 font-normal">· {formatDate(g.createdAt)}</span>
              )}
            </Link>
            {g.items.map((item) => (
              <button key={item.key} draggable onClick={() => choose(item)} onDragStart={(e) => dragPost(e, item, net)}
                className="group flex min-w-0 cursor-grab items-center gap-2 rounded-xl border p-2.5 text-left transition-colors hover:border-brand/40 hover:bg-brand-soft/50 active:cursor-grabbing">
                <GripVertical className="size-3.5 shrink-0 text-muted-foreground/60" />
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-[13px] leading-5 font-medium">{item.storyTitle}</span>
                  {item.deliveries[net] && <span className="text-xs text-brand">Draft</span>}
                </span>
                <BrandIcon id={net} className="size-3.5" />
              </button>
            ))}
          </section>
        ))}
        {!count && <p className="text-sm text-muted-foreground">{groups.length ? `No unscheduled posts for ${channels[net].name}.` : "Start a research run to create your first posts."}</p>}
      </div>
    </aside>
  );
}

type PostDialogProps = {
  selection: Selection;
  when?: number;
  groups: PostGroup[];
  now: number;
  onChange: (entry?: DemoDelivery) => void;
  onSave: (entry?: DemoDelivery) => void;
};

function PostDialog({ selection, when, groups, now, onChange, onSave }: PostDialogProps) {
  const [{ item, net }, select] = useState(selection);
  const [time, setTime] = useState(() => when ? localDate(when) : "");
  const [saving, setSaving] = useState(false);
  const entry = item.deliveries[net];
  const status = entry && deliveryStatus(entry, now);
  const movable = status === "scheduled";
  const choose = when !== undefined && !movable;
  const items = groups.flatMap((g) => g.items);
  const title = when ? (movable ? "Reschedule post" : "Schedule post") : status === "published" ? "Published post" : "Scheduled post";

  async function save() {
    const date = new Date(time);
    if (!(date.getTime() > Date.now())) return toast.error("Pick a time in the future.");
    setSaving(true);
    try {
      const result = await updatePlanner({ runId: item.runId, postId: item.postId, net, fromPlanner: !!entry }, "schedule", date);
      onSave(result);
      toast.success(`${channels[net].name} · Scheduled for ${formatDate(date.getTime())}`);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <DialogContent className="max-h-[90dvh] grid-cols-1 overflow-y-auto sm:max-w-lg">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>Postiz demo · Nothing goes live.</DialogDescription>
      </DialogHeader>
      {choose ? (
        <div className="grid min-w-0 grid-cols-1 gap-3">
          <NetToggle value={net} onChange={(next) => {
            const other = available(item, next) ? item : items.find((i) => available(i, next));
            if (other) select({ item: other, net: next });
            else toast.info(`No unscheduled posts for ${channels[next].name}.`);
          }} />
          <select aria-label="Choose post" value={item.key} onChange={(e) => select({ item: items.find((i) => i.key === e.target.value)!, net })}
            className="h-9 min-w-0 truncate rounded-lg border bg-background px-2 text-sm">
            {groups.map((g) => (
              <optgroup key={g.id} label={`${g.product} · ${formatDate(g.createdAt)}`}>
                {g.items.filter((i) => available(i, net)).map((i) => <option key={i.key} value={i.key}>{i.storyTitle}</option>)}
              </optgroup>
            ))}
          </select>
        </div>
      ) : (
        <div>
          <h3 className="font-semibold">{item.storyTitle}</h3>
          <p className="mt-1 text-xs text-muted-foreground">{item.product} · {channels[net].name} {entry && `· ${formatDate(entry.publishAt ?? entry.at)}`}</p>
        </div>
      )}
      {when && (
        <label className="grid min-w-0 gap-1.5 text-xs font-medium">
          Publish time · {Intl.DateTimeFormat().resolvedOptions().timeZone}
          <Input type="datetime-local" value={time} onChange={(e) => setTime(e.target.value)} />
        </label>
      )}
      <div className="max-h-[38dvh] overflow-y-auto rounded-xl border">
        <PostBody key={item.key + net} item={item} net={net} entry={entry} />
      </div>
      <DialogFooter className="flex-row flex-wrap items-center justify-end gap-2">
        <Button asChild variant="ghost" size="sm" className="mr-auto">
          <Link href={postHref(item.runId, item.postId, net)}><Pencil /> Edit</Link>
        </Button>
        {entry && (
          <PostizMenu key={item.key + net} runId={item.runId} postId={item.postId} net={net} entry={entry} media={entry.media} fromPlanner onChange={onChange} />
        )}
        {when && (
          <Button onClick={save} disabled={saving || !time}>
            {saving ? <Loader2 className="animate-spin" /> : <CalendarClock />} {movable ? "Reschedule" : "Schedule"}
          </Button>
        )}
      </DialogFooter>
    </DialogContent>
  );
}
