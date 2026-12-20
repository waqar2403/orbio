import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { authEnabled } from "./session";
import type { Net } from "./types";

// Per-account settings: a connected Postiz account and the auto-schedule agent.
// With Supabase they live in the user's app_metadata, which only the server's secret key can change.
// Without Supabase (local mode) they live in data/settings.json.

export type PostizChannel = { id: string; name: string; identifier: string; picture?: string };
export type PostizAccount = { key: string; url?: string; channels: PostizChannel[] };
export type AutoSchedule = {
  on: boolean; // also schedule new posts when a research run finishes
  nets: Net[];
  days: number[]; // 0 is Sunday
  times: string[]; // "09:00", in the account's time zone
  tz: string;
};
export type UserSettings = { postiz?: PostizAccount; autoSchedule?: AutoSchedule };

export const DEFAULT_AUTO: AutoSchedule = { on: false, nets: ["x", "linkedin"], days: [1, 2, 3, 4, 5], times: ["09:30", "16:00"], tz: "UTC" };

const admin = (uid: string) => `${process.env.SUPABASE_URL!.replace(/\/+$/, "")}/auth/v1/admin/users/${uid}`;
const headers = () => ({ apikey: process.env.SUPABASE_SECRET_KEY!, Authorization: `Bearer ${process.env.SUPABASE_SECRET_KEY}`, "Content-Type": "application/json" });
const FILE = path.join(process.env.DATA_DIR || (process.env.VERCEL ? "/tmp/orbio" : path.join(process.cwd(), "data")), "settings.json");

export async function getSettings(uid: string): Promise<UserSettings> {
  if (!authEnabled()) {
    const all = JSON.parse(await readFile(FILE, "utf8").catch(() => "{}")) as Record<string, UserSettings>;
    return all[uid] ?? {};
  }
  const res = await fetch(admin(uid), { headers: headers(), signal: AbortSignal.timeout(10_000) });
  if (!res.ok) return {};
  const user = (await res.json()) as { app_metadata?: { orbio?: UserSettings } };
  return user.app_metadata?.orbio ?? {};
}

export async function saveSettings(uid: string, patch: Partial<UserSettings>) {
  const next = { ...(await getSettings(uid)), ...patch };
  for (const k of Object.keys(patch) as (keyof UserSettings)[]) if (patch[k] === undefined) delete next[k];
  if (!authEnabled()) {
    const all = JSON.parse(await readFile(FILE, "utf8").catch(() => "{}")) as Record<string, UserSettings>;
    all[uid] = next;
    await mkdir(path.dirname(FILE), { recursive: true });
    await writeFile(FILE, JSON.stringify(all, null, 2));
    return next;
  }
  const res = await fetch(admin(uid), { method: "PUT", headers: headers(), body: JSON.stringify({ app_metadata: { orbio: next } }), signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error("Couldn't save your settings. Try again.");
  return next;
}
