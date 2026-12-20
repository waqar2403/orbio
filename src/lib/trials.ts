import "server-only";
import fs from "node:fs";
import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import type { NextResponse } from "next/server";
import { secureCookies } from "./auth";
import type { Session } from "./session";

// Orbio runs research on its own Qwen and Olostep keys for now. Each device gets a few free
// research runs, marked by a long-lived cookie, and the whole site has a daily cap, so clearing
// cookies can't spend more than that. The counts live in a small file next to the media, so a
// deleted run still counts. One server process writes it, one change at a time.

export const DEVICE_COOKIE = "orbio_device";
export const TRIAL_RUNS = Math.max(0, Number(process.env.TRIAL_RUNS_PER_DEVICE ?? 2));
const DAILY_RUNS = Math.max(0, Number(process.env.DAILY_RUN_LIMIT ?? 30));
const UNLIMITED = (process.env.UNLIMITED_EMAILS ?? "")
  .split(",")
  .map((e) => e.trim().toLowerCase())
  .filter(Boolean);
// The app folder is read-only on Vercel, where only /tmp can be written (and it resets between instances).
const FILE = path.join(process.env.DATA_DIR || (process.env.VERCEL ? "/tmp/orbio" : path.join(process.cwd(), "data")), "trials.json");
const KEEP_DAYS = 7;

type Ledger = { devices: Record<string, number>; days: Record<string, number> };

const validDevice = (id?: string): id is string => !!id && /^[a-f0-9]{32}$/.test(id);
// The file keeps a hash of the cookie, not the cookie itself.
const key = (device: string) => createHash("sha256").update(device).digest("hex").slice(0, 32);
const today = () => new Date().toISOString().slice(0, 10);

// Local mode without accounts, and the emails in UNLIMITED_EMAILS, have no limits.
export const unlimited = (s: Session) => !!s.open || UNLIMITED.includes(s.email.toLowerCase());

function load(): Ledger {
  try {
    const l = JSON.parse(fs.readFileSync(FILE, "utf8"));
    return { devices: l.devices ?? {}, days: l.days ?? {} };
  } catch {
    return { devices: {}, days: {} };
  }
}

function save(l: Ledger) {
  const days = Object.keys(l.days).sort().slice(-KEEP_DAYS);
  const out: Ledger = { devices: l.devices, days: Object.fromEntries(days.map((d) => [d, l.days[d]])) };
  fs.mkdirSync(path.dirname(FILE), { recursive: true });
  fs.writeFileSync(FILE + ".tmp", JSON.stringify(out));
  fs.renameSync(FILE + ".tmp", FILE);
}

let queue: Promise<unknown> = Promise.resolve();
function serial<T>(fn: () => T): Promise<T> {
  const next = queue.then(fn);
  queue = next.catch(() => {});
  return next;
}

// Free runs left on this device, for the form.
export function runsLeft(device?: string) {
  const used = validDevice(device) ? (load().devices[key(device)] ?? 0) : 0;
  return Math.max(0, TRIAL_RUNS - used);
}

export type Claim = { ok: boolean; error?: string; device: string; fresh: boolean; counted: boolean };

// Takes one free run for this device, if it has one left and the site is under today's cap.
export function claimRun(cookie: string | undefined, session: Session): Promise<Claim> {
  const fresh = !validDevice(cookie);
  const device = fresh ? randomBytes(16).toString("hex") : cookie;
  if (unlimited(session)) return Promise.resolve({ ok: true, device, fresh, counted: false });
  return serial(() => {
    const l = load();
    const k = key(device);
    const d = today();
    if ((l.devices[k] ?? 0) >= TRIAL_RUNS) {
      const error = TRIAL_RUNS === 2 ? "You've used both free research runs on this device." : `You've used the ${TRIAL_RUNS} free research runs on this device.`;
      return { ok: false, error, device, fresh, counted: false };
    }
    if ((l.days[d] ?? 0) >= DAILY_RUNS) {
      return { ok: false, error: "Orbio has reached today's research limit. Please try again tomorrow.", device, fresh, counted: false };
    }
    l.devices[k] = (l.devices[k] ?? 0) + 1;
    l.days[d] = (l.days[d] ?? 0) + 1;
    save(l);
    return { ok: true, device, fresh, counted: true };
  });
}

// Gives the run back when it couldn't be created.
export function releaseRun(claim: Claim): Promise<void> {
  if (!claim.counted) return Promise.resolve();
  return serial(() => {
    const l = load();
    const k = key(claim.device);
    const d = today();
    if (l.devices[k]) l.devices[k] -= 1;
    if (l.days[d]) l.days[d] -= 1;
    save(l);
  });
}

// A new device gets its cookie with the first answer, kept for 400 days (the most browsers allow).
export function rememberDevice(res: NextResponse, claim: Claim) {
  if (!claim.fresh) return;
  res.cookies.set(DEVICE_COOKIE, claim.device, { httpOnly: true, sameSite: "lax", secure: secureCookies(), path: "/", maxAge: 400 * 86_400 });
}
