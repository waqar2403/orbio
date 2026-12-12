"use client";

import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Plus } from "lucide-react";
import { BrandIcon } from "@/components/platform-icon";
import { Button } from "@/components/ui/button";
import { channels } from "@/lib/postiz";
import type { PostItem } from "@/lib/posts";
import type { DemoDelivery, Net } from "@/lib/types";
import { cn } from "@/lib/utils";

export type CalendarEntry = {
  item: PostItem;
  entry: DemoDelivery;
  date: Date;
  published: boolean;
};

type Props = {
  cursor: Date;
  today: Date;
  events: CalendarEntry[];
  navigate: (date: Date) => void;
  open: (event: CalendarEntry) => void;
  schedule: (date: Date, hour?: number, dropped?: string) => void;
  showDay: (date: Date) => void;
};

const dragType = "application/x-orbio-post";
export function dragPost(e: DragEvent, item: PostItem, net: Net) {
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData(dragType, item.key + ":" + net);
}

export const dayLabel = (d: Date) => d.toLocaleDateString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric" });
export const timeLabel = (d: Date) => d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
export const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
const plusDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const weekdays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function periodLabel(cursor: Date, start: Date, week: boolean) {
  if (!week) return cursor.toLocaleDateString("en-US", { month: "long", year: "numeric" });
  return new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" }).formatRange(start, plusDays(start, 6));
}

export function PlannerCalendar(props: Props) {
  const { cursor, navigate, today, events } = props;
  const [week, setWeek] = useState(false);
  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const first = week ? cursor : new Date(year, month, 1);
  const start = plusDays(first, -first.getDay());
  const totalDays = first.getDay() + new Date(year, month + 1, 0).getDate();
  const days = Array.from({ length: week ? 7 : Math.ceil(totalDays / 7) * 7 }, (_, i) => plusDays(start, i));
  const label = periodLabel(cursor, start, week);
  const byDay = days.map((date) => events.filter((event) => sameDay(event.date, date)));
  const weekGrid = useRef<HTMLDivElement>(null);
  const firstHour = byDay.flat()[0]?.date.getHours() ?? 8;
  useEffect(() => {
    if (weekGrid.current) weekGrid.current.scrollTop = Math.max(0, firstHour - 2) * 56;
  }, [week, label, firstHour]);

  function move(direction: number) {
    navigate(week ? plusDays(cursor, direction * 7) : new Date(year, month + direction, 1));
  }

  return (
    <section aria-label="Publishing calendar" className="min-w-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <Button variant="outline" onClick={() => navigate(new Date())}>Today</Button>
          <Button variant="ghost" size="icon" aria-label={week ? "Previous week" : "Previous month"} onClick={() => move(-1)}><ChevronLeft /></Button>
          <Button variant="ghost" size="icon" aria-label={week ? "Next week" : "Next month"} onClick={() => move(1)}><ChevronRight /></Button>
          <h2 aria-live="polite" className="ml-1 text-base font-semibold tracking-tight sm:text-lg">{label}</h2>
        </div>
        <div role="group" aria-label="Calendar view" className="inline-flex rounded-full border bg-muted/60 p-0.5">
          {["Month", "Week"].map((name) => (
            <button key={name} aria-pressed={week === (name === "Week")} onClick={() => setWeek(name === "Week")}
              className="cursor-pointer rounded-full px-3 py-1 text-sm aria-pressed:bg-background aria-pressed:font-medium aria-pressed:shadow-sm">
              {name}
            </button>
          ))}
        </div>
      </div>
      <div className="overflow-hidden rounded-2xl border bg-card">
        {week ? (
          <div ref={weekGrid} className="h-[min(56vh,570px)] min-h-80 overflow-y-auto">
            <div className="sticky top-0 z-10 grid grid-cols-[2.75rem_repeat(7,minmax(0,1fr))] border-b bg-card py-2">
              <span />
              {days.map((day, i) => (
                <button key={i} onClick={() => props.showDay(day)} aria-label={dayLabel(day)} className="grid cursor-pointer justify-items-center gap-1 text-xs text-muted-foreground hover:text-brand">
                  {weekdays[i]}
                  <DayNumber date={day} today={today} />
                </button>
              ))}
            </div>
            {Array.from({ length: 24 }, (_, hour) => (
              <div key={hour} className="grid min-h-14 grid-cols-[2.75rem_repeat(7,minmax(0,1fr))] border-b last:border-b-0">
                <span className="pt-1 text-center text-[10px] text-muted-foreground tabular-nums">{String(hour).padStart(2, "0")}:00</span>
                {days.map((day, i) => (
                  <CalendarCell key={i} {...props} date={day} hour={hour} events={byDay[i].filter((event) => event.date.getHours() === hour)} />
                ))}
              </div>
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-7 border-b bg-muted/40">
              {weekdays.map((day) => <div key={day} className="py-2.5 text-center text-xs font-medium text-muted-foreground">{day}</div>)}
            </div>
            <div className="grid grid-cols-7">
              {days.map((day, i) => (
                <CalendarCell key={day.getTime()} {...props} date={day} events={byDay[i]}>
                  <DayNumber date={day} today={today} />
                </CalendarCell>
              ))}
            </div>
          </>
        )}
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-brand" />Scheduled</span>
        <span className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-emerald-600" />Published</span>
        <span className="ml-auto">{Intl.DateTimeFormat().resolvedOptions().timeZone}</span>
      </div>
    </section>
  );
}

function DayNumber({ date, today }: { date: Date; today: Date }) {
  return (
    <span aria-current={sameDay(date, today) ? "date" : undefined}
      className="grid size-7 place-items-center rounded-full text-[13px] font-medium tabular-nums aria-[current=date]:bg-brand aria-[current=date]:text-white">
      {date.getDate()}
    </span>
  );
}

function CalendarCell({ cursor, date, today, events, hour, open, showDay, schedule, children }: Props & {
  date: Date; hour?: number; children?: ReactNode;
}) {
  const [over, setOver] = useState(false);
  const month = hour === undefined;
  const past = date < plusDays(today, 0) || (hour !== undefined && sameDay(date, today) && hour < today.getHours());
  const name = dayLabel(date) + (month ? "" : ` at ${hour}:00`);
  const count = events.length;
  const limit = 2;

  return (
    <div
      className={cn(
        "group relative flex min-w-0 flex-col items-center gap-1 border-l px-1 py-1",
        month && "min-h-16 border-t first:border-l-0 sm:min-h-[clamp(88px,10.5vh,124px)] [&:nth-child(-n+7)]:border-t-0 [&:nth-child(7n+1)]:border-l-0",
        month && date.getMonth() !== cursor.getMonth() && "bg-muted/35 text-muted-foreground/65",
        sameDay(date, today) && "bg-brand-soft/50",
        !past && "hover:bg-brand-soft/70",
        over && "bg-brand-soft ring-2 ring-brand ring-inset",
      )}
      onDragOver={(e) => {
        if (past || !e.dataTransfer.types.includes(dragType)) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => { if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setOver(false); }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const key = e.dataTransfer.getData(dragType);
        if (key && !past) schedule(date, hour, key);
      }}
    >
      <button
        aria-label={count ? `${name}, ${count} ${count === 1 ? "post" : "posts"}` : `Schedule on ${name}`}
        disabled={past && !count}
        className="absolute inset-0 cursor-pointer focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-inset disabled:cursor-default"
        onClick={() => count ? showDay(date) : schedule(date, hour)}
      >
        {!past && !count && <Plus className="absolute top-2 right-1.5 hidden size-3.5 text-brand group-hover:sm:block" />}
      </button>
      {children && <div className="pointer-events-none relative">{children}</div>}
      {count > 0 && (
        <>
          <div className="pointer-events-none relative flex gap-0.5 sm:hidden">
            {events.slice(0, 3).map((event) => <span key={event.item.key + event.entry.net} className={cn("size-1.5 rounded-full", event.published ? "bg-emerald-600" : "bg-brand")} />)}
          </div>
          {events.slice(0, limit).map((event) => {
            const { item, entry, published } = event;
            const label = `${timeLabel(event.date)} · ${channels[entry.net].name} · ${item.product} · ${item.storyTitle}`;
            return (
              <button
                key={item.key + entry.net} title={label} aria-label={label}
                onClick={() => open(event)} draggable={!published} onDragStart={(e) => dragPost(e, item, entry.net)}
                className={cn(
                  "relative hidden w-full cursor-pointer rounded-md border-l-2 px-1.5 py-1 text-left text-[11px] leading-tight font-medium sm:block",
                  published ? "border-emerald-600 bg-emerald-50 text-emerald-900 hover:bg-emerald-100" : "border-brand bg-blue-100 text-blue-950 hover:bg-blue-200",
                )}
              >
                <span className="flex items-center gap-1 font-semibold tabular-nums">
                  <BrandIcon id={entry.net} className="size-3" /> {timeLabel(event.date)}
                </span>
                <span className="mt-0.5 block truncate">{item.storyTitle}</span>
              </button>
            );
          })}
          {count > limit && (
            <button onClick={() => showDay(date)} className="relative hidden w-full pl-1 text-left text-[11px] font-medium text-muted-foreground hover:text-brand sm:block">+{count - limit} more</button>
          )}
        </>
      )}
    </div>
  );
}
