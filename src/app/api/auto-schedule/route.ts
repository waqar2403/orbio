import { NextResponse } from "next/server";
import { visibleRuns } from "@/lib/access";
import { getSession } from "@/lib/auth";
import { autoSchedule } from "@/lib/auto-schedule";
import { getSettings, saveSettings, DEFAULT_AUTO, type AutoSchedule } from "@/lib/user-settings";
import type { Net } from "@/lib/types";

export const maxDuration = 300;

function parse(v: unknown): AutoSchedule | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  const nets = Array.isArray(o.nets) ? (o.nets.filter((n) => n === "x" || n === "linkedin") as Net[]) : [];
  const days = Array.isArray(o.days) ? [...new Set(o.days.filter((d) => Number.isInteger(d) && (d as number) >= 0 && (d as number) <= 6) as number[])] : [];
  const times = Array.isArray(o.times) ? [...new Set(o.times.filter((t) => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)) as string[])].slice(0, 4) : [];
  if (!nets.length || !days.length || !times.length) return null;
  return { on: !!o.on, nets, days, times, tz: typeof o.tz === "string" && o.tz.length < 64 ? o.tz : "UTC" };
}

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Log in to continue." }, { status: 401 });
  return NextResponse.json({ settings: (await getSettings(session.uid)).autoSchedule ?? DEFAULT_AUTO });
}

// Saves the agent's settings and, with run: true, schedules every post not in the planner yet.
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Log in to continue." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const s = parse(body.settings);
  if (!s) return NextResponse.json({ error: "Pick at least one network, one day and one time." }, { status: 400 });
  // "all" schedules every run's posts; a run id schedules only that research.
  const runs = await visibleRuns();
  const only = body.run && typeof body.runId === "string" && body.runId !== "all" ? body.runId : undefined;
  if (only && !runs.some((r) => r.id === only)) return NextResponse.json({ error: "Research not found." }, { status: 404 });
  const saved = await saveSettings(session.uid, { autoSchedule: s });
  if (!body.run) return NextResponse.json({ settings: s, scheduled: [], failed: [] });
  const account = session.demo ? undefined : saved.postiz;
  const result = await autoSchedule(runs, s, account, Date.now(), only);
  return NextResponse.json({ settings: s, ...result, live: !!account });
}
