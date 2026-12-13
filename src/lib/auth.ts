import "server-only";
import { createHmac } from "node:crypto";
import { cookies } from "next/headers";
import { connection, type NextResponse } from "next/server";
import { authEnabled, readSession, SESSION_COOKIE, SESSION_DAYS, signSession, type Session } from "./session";
import type { Run } from "./types";

// Email and password accounts in Supabase Auth, called over its REST API with the server's secret key.
// Accounts are created confirmed, so no confirmation email is sent.

export const DEMO_EMAIL = "demo@example.com";
const LOCAL: Session = { uid: "local", email: "local", open: true, exp: Number.MAX_SAFE_INTEGER };

export async function getSession(): Promise<Session | null> {
  // A session belongs to one request, so whatever reads it renders per request, never at build time.
  await connection();
  if (!authEnabled()) return LOCAL;
  return readSession((await cookies()).get(SESSION_COOKIE)?.value);
}

// Runs from before accounts existed have no owner. They belong to the demo account.
export const owns = (s: Session, r: Pick<Run, "owner">) => !!s.open || r.owner === s.uid || (!r.owner && !!s.demo);

type User = { uid: string; email: string };
const base = () => `${process.env.SUPABASE_URL!.replace(/\/+$/, "")}/auth/v1`;

async function gotrue(path: string, body: object, admin = false) {
  const secret = process.env.SUPABASE_SECRET_KEY!;
  const apikey = admin ? secret : process.env.SUPABASE_PUBLISHABLE_KEY || secret;
  const res = await fetch(base() + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey, ...(admin ? { Authorization: `Bearer ${secret}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  return { ok: res.ok, status: res.status, data };
}

export async function passwordSignIn(email: string, password: string): Promise<User | null> {
  const r = await gotrue("/token?grant_type=password", { email, password });
  const user = r.data.user as { id?: string; email?: string } | undefined;
  return r.ok && user?.id ? { uid: user.id, email: user.email ?? email } : null;
}

// "ok", "exists", or a message to show.
export async function createAccount(email: string, password: string): Promise<string> {
  const r = await gotrue("/admin/users", { email, password, email_confirm: true }, true);
  if (r.ok) return "ok";
  const msg = String(r.data.msg ?? r.data.message ?? r.data.error_description ?? "");
  if (r.data.error_code === "email_exists" || /already|exists|registered/i.test(msg)) return "exists";
  if (/password/i.test(msg)) return msg;
  return "Couldn't create the account. Try again.";
}

// The demo account's password is derived on the server and never shown, unless DEMO_PASSWORD is set.
const demoPassword = () =>
  process.env.DEMO_PASSWORD || createHmac("sha256", process.env.SUPABASE_SECRET_KEY ?? "").update("orbio-demo-account").digest("base64url").slice(0, 32);

export async function demoSignIn(): Promise<User | null> {
  const user = await passwordSignIn(DEMO_EMAIL, demoPassword());
  if (user) return user;
  const created = await createAccount(DEMO_EMAIL, demoPassword());
  return created === "ok" ? passwordSignIn(DEMO_EMAIL, demoPassword()) : null;
}

// COOKIE_SECURE=false lets a server reached over plain http (no domain or certificate yet) keep people signed in.
export const secureCookies = () => (process.env.COOKIE_SECURE ? process.env.COOKIE_SECURE !== "false" : process.env.NODE_ENV === "production");

export function setSession(res: NextResponse, user: User) {
  res.cookies.set(SESSION_COOKIE, signSession({ uid: user.uid, email: user.email, demo: user.email === DEMO_EMAIL }), {
    httpOnly: true,
    sameSite: "lax",
    secure: secureCookies(),
    path: "/",
    maxAge: SESSION_DAYS * 86_400,
  });
  return res;
}

export function clearSession(res: NextResponse) {
  res.cookies.set(SESSION_COOKIE, "", { httpOnly: true, sameSite: "lax", path: "/", maxAge: 0 });
  return res;
}
