"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { CalendarClock, CalendarDays, Check, ChevronDown, FilePenLine, Loader2, Send, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { BrandIcon } from "@/components/platform-icon";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { formatDate } from "@/lib/format";
import { channels, deliveryStatus, mediaNames } from "@/lib/postiz";
import type { DemoDelivery, MediaChoice, Net } from "@/lib/types";

const labels = { draft: "Draft", scheduled: "Scheduled", published: "Published" };
const styles = {
  draft: "bg-muted text-foreground hover:bg-muted/75",
  scheduled: "bg-brand-soft text-brand-ink hover:bg-brand/15",
  published: "bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:bg-emerald-950 dark:text-emerald-300",
};
const icons = { draft: FilePenLine, scheduled: CalendarClock, published: Check };

// Wake up only when the next simulated publication is due, including after a reload.
export function useDeliveryClock(times: (number | undefined)[]) {
  const [now, setNow] = useState(0);
  const next = Math.min(...times.filter((t): t is number => t !== undefined && t > now));
  useEffect(() => {
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(() => setNow(Date.now()), Math.min(2_147_483_647, Math.max(0, next - Date.now())));
    return () => clearTimeout(timer);
  }, [next, now]);
  return now;
}

export function localDate(time?: number) {
  const date = new Date(time ?? Date.now());
  if (time === undefined) {
    date.setDate(date.getDate() + 1);
    date.setHours(10, 0, 0, 0);
  }
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
}

type Action = "draft" | "schedule" | "publish" | "remove";

export async function updatePlanner({ runId, storyId, net, fromPlanner }: MenuProps, type: Action, date?: Date) {
  const res = await fetch("/api/postiz", {
    method: type === "remove" ? "DELETE" : "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      runId, storyId, integrationId: channels[net].id, type, fromPlanner,
      date: date?.toISOString(),
    }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? "Couldn’t update the planner.");
  return data.entry as DemoDelivery | undefined;
}

type MenuProps = {
  runId: string;
  storyId: string;
  net: Net;
  media?: MediaChoice;
  entry?: DemoDelivery;
  fromPlanner?: boolean;
  disabled?: boolean;
  onChange?: (entry?: DemoDelivery) => void;
};

export function PostizMenu({ runId, storyId, net, media, entry, fromPlanner = false, disabled, onChange }: MenuProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [refreshing, refresh] = useTransition();
  const [dialog, setDialog] = useState<"schedule" | "remove" | null>(null);
  const [when, setWhen] = useState("");
  const now = useDeliveryClock([entry?.publishAt]);
  const status = entry && deliveryStatus(entry, now);
  const Icon = status ? icons[status] : Send;
  const channel = channels[net];
  const plannerUrl = `/planner?${new URLSearchParams({ run: runId, story: storyId, network: net })}`;
  const pending = busy || refreshing;
  const scheduled = status === "scheduled";
  const attachment = mediaNames[media?.kind ?? "quote"];

  async function send(type: Action) {
    const date = new Date(when);
    if (type === "schedule" && !(date.getTime() > Date.now())) return toast.error("Pick a time in the future.");
    setBusy(true);
    try {
      const changed = await updatePlanner({ runId, storyId, net, fromPlanner }, type, type === "schedule" ? date : undefined);
      setDialog(null);
      onChange?.(changed);
      refresh(() => router.refresh());
      const message = type === "schedule"
        ? `Scheduled for ${formatDate(date.getTime())}`
        : { draft: "Draft saved", publish: "Published in demo", remove: "Removed from planner" }[type];
      toast.success(`${channel.name} · ${message}`, {
        action: !fromPlanner && type !== "remove" ? { label: "View planner", onClick: () => router.push(plannerUrl) } : undefined,
      });
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            size="sm"
            variant={status ? "secondary" : "default"}
            className={status ? styles[status] : undefined}
            disabled={pending || disabled}
            title={scheduled && entry?.publishAt ? formatDate(entry.publishAt) : "Postiz demo"}
          >
            {pending ? <Loader2 className="animate-spin" /> : <Icon />}
            {status ? labels[status] : "Send"} <ChevronDown className="opacity-70" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="flex items-center gap-2 px-2 py-1.5">
            <BrandIcon id="postiz" /> Postiz
            <span className="ml-auto rounded-full bg-brand-soft px-2 py-0.5 text-xs text-brand-ink">Demo</span>
          </DropdownMenuLabel>
          <div className="grid gap-1 px-2 pb-1.5 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5"><BrandIcon id={net} className="size-3" /> {channel.name} · {attachment}</span>
            {scheduled && entry?.publishAt && <span>Scheduled for {formatDate(entry.publishAt)}</span>}
            <span>Nothing is sent to a live account.</span>
          </div>
          {status !== "published" && (
            <>
              <DropdownMenuSeparator />
              {!(fromPlanner && status === "draft") && (
                <DropdownMenuItem onSelect={() => send("draft")}>
                  <FilePenLine /> {scheduled ? "Move to drafts" : status === "draft" ? "Update draft" : "Save as draft"}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onSelect={() => {
                setWhen(localDate(entry?.publishAt));
                setDialog("schedule");
              }}>
                <CalendarClock /> {scheduled ? "Reschedule" : "Schedule"}
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => send("publish")}><Send /> Publish now</DropdownMenuItem>
            </>
          )}
          <DropdownMenuSeparator />
          {!fromPlanner && (
            <DropdownMenuItem asChild>
              <Link href={plannerUrl}><CalendarDays /> View planner</Link>
            </DropdownMenuItem>
          )}
          {entry && (
            <DropdownMenuItem variant="destructive" onSelect={() => setDialog("remove")}>
              <Trash2 /> Remove from planner
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={dialog !== null} onOpenChange={(open) => { if (!open) setDialog(null); }}>
        <DialogContent>
          {dialog === "remove" ? (
            <>
              <DialogHeader>
                <DialogTitle>Remove this {channel.name} entry?</DialogTitle>
                <DialogDescription>This clears the demo entry from your planner. The original post stays in the research run.</DialogDescription>
              </DialogHeader>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDialog(null)}>Cancel</Button>
                <Button variant="destructive" onClick={() => send("remove")} disabled={pending}>Remove</Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <DialogHeader>
                <DialogTitle>{scheduled ? "Reschedule" : "Schedule"} on {channel.name}</DialogTitle>
                <DialogDescription>The Postiz demo marks this post as published at the selected time. Nothing goes live.</DialogDescription>
              </DialogHeader>
              <div className="grid min-w-0 gap-2">
                <label className="text-xs font-medium" htmlFor={`publish-${runId}-${storyId}-${net}`}>Publish time · {Intl.DateTimeFormat().resolvedOptions().timeZone}</label>
                <Input id={`publish-${runId}-${storyId}-${net}`} type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} />
                <span className="text-xs text-muted-foreground">{attachment} attached</span>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setDialog(null)}>Cancel</Button>
                <Button onClick={() => send("schedule")} disabled={pending || !when}>
                  {pending ? <Loader2 className="animate-spin" /> : <CalendarClock />} {scheduled ? "Reschedule" : "Schedule"}
                </Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
