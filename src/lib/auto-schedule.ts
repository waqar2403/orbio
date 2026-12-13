import "server-only";
import { deliver } from "./delivery";
import { deliveryFor, deliveryStatus } from "./postiz";
import { authEnabled } from "./session";
import { postNets, postKey, type DemoDelivery, type Net, type Run } from "./types";
import { getSettings, type AutoSchedule, type PostizAccount } from "./user-settings";

// The auto-schedule agent: puts every post that isn't in the planner yet into the next free slots.
// It alternates between research runs so one product doesn't fill a whole week, and never puts two
// posts in the same slot on one network.

const MAX_PER_RUN = 40;

// A wall-clock time in a time zone, as a timestamp.
function zoned(y: number, m: number, d: number, hh: number, mm: number, tz: string) {
  const offset = (t: number) => {
    const p = Object.fromEntries(
      new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })
        .formatToParts(new Date(t))
        .map((x) => [x.type, x.value]),
    );
    return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - t;
  };
  const guess = Date.UTC(y, m, d, hh, mm);
  return guess - offset(guess - offset(guess));
}

// Future slots for the chosen days and times, in order, for up to 8 weeks.
export function slots(s: AutoSchedule, now: number, limit: number) {
  const tz = safeZone(s.tz);
  const today = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date(now)).map((x) => [x.type, x.value]));
  const times = [...s.times].sort();
  const out: number[] = [];
  for (let i = 0; i < 56 && out.length < limit; i++) {
    const date = new Date(Date.UTC(+today.year, +today.month - 1, +today.day + i));
    if (!s.days.includes(date.getUTCDay())) continue;
    for (const t of times) {
      const [hh, mm] = t.split(":").map(Number);
      const at = zoned(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), hh, mm, tz);
      if (at > now + 15 * 60_000) out.push(at);
    }
  }
  return out.slice(0, limit);
}

const safeZone = (tz: string) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return tz;
  } catch {
    return "UTC";
  }
};

export type AutoResult = { scheduled: { runId: string; postId: string; net: Net; publishAt: number }[]; failed: string[] };

// only: schedule the posts of that one run. Slots taken by every run still count, so nothing doubles up.
export async function autoSchedule(runs: Run[], s: AutoSchedule, account?: PostizAccount, now = Date.now(), only?: string): Promise<AutoResult> {
  const result: AutoResult = { scheduled: [], failed: [] };
  if (!s.nets.length || !s.days.length || !s.times.length) return result;
  const ready = runs.filter((r) => r.status === "done").sort((a, b) => b.createdAt - a.createdAt);
  for (const net of s.nets) {
    // Slots already taken on this network, from every run.
    const taken = new Set(
      ready.flatMap((r) =>
        Object.values(r.postiz ?? {})
          .filter((e): e is DemoDelivery => "net" in e && e.net === net && !!e.publishAt && deliveryStatus(e, now) === "scheduled")
          .map((e) => Math.round(e.publishAt! / 60_000)),
      ),
    );
    // Posts not in the planner yet, taken in turn from each run.
    const queues = ready.filter((r) => !only || r.id === only).map((r) =>
      (r.posts ?? [])
        .filter((p) => !p.rejected && postNets(p).includes(net) && !deliveryFor(r, postKey(p), net))
        .slice(0, MAX_PER_RUN)
        .map((p) => ({ runId: r.id, postId: postKey(p) })),
    );
    const order: { runId: string; postId: string }[] = [];
    while (queues.some((q) => q.length)) for (const q of queues) if (q.length) order.push(q.shift()!);
    const free = slots(s, now, order.length + taken.size).filter((at) => !taken.has(Math.round(at / 60_000)));
    for (const [i, item] of order.entries()) {
      const publishAt = free[i];
      if (!publishAt) break;
      const r = await deliver({ ...item, net, type: "schedule", publishAt, account });
      if ("ok" in r) result.scheduled.push({ ...item, net, publishAt });
      else result.failed.push(`${item.postId} on ${net === "x" ? "X" : "LinkedIn"}: ${r.error}`);
    }
  }
  return result;
}

// Called when a research run finishes: schedules its posts if the owner turned the agent on.
export async function autoScheduleFinished(run: Run) {
  const uid = run.owner ?? (authEnabled() ? undefined : "local");
  if (!uid || run.status !== "done") return null;
  const settings = await getSettings(uid);
  if (!settings.autoSchedule?.on) return null;
  return autoSchedule([run], settings.autoSchedule, settings.postiz);
}
