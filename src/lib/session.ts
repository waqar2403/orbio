import { createHash, createHmac, timingSafeEqual } from "node:crypto";

// A signed session cookie. Used by proxy.ts and by server code, so it has no Next.js imports.
// Accounts need Supabase. Without it (local JSON mode) the app has no login and everything is open.

export const SESSION_COOKIE = "orbio_session";
export const SESSION_DAYS = 7;
export type Session = { uid: string; email: string; demo?: boolean; open?: boolean; exp: number };

export const authEnabled = () => !!(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);

// AUTH_SECRET if set, otherwise derived from the Supabase secret key, which never leaves the server.
const secret = () => process.env.AUTH_SECRET || createHash("sha256").update(`orbio-session:${process.env.SUPABASE_SECRET_KEY ?? ""}`).digest("hex");
const mac = (data: string) => createHmac("sha256", secret()).update(data).digest("base64url");

export function signSession(s: Omit<Session, "exp">) {
  const body = Buffer.from(JSON.stringify({ ...s, exp: Date.now() + SESSION_DAYS * 86_400_000 })).toString("base64url");
  return `${body}.${mac(body)}`;
}

export function readSession(token?: string): Session | null {
  const [body, sig] = (token ?? "").split(".");
  if (!body || !sig) return null;
  const want = Buffer.from(mac(body));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Session;
    return s.uid && s.exp > Date.now() ? s : null;
  } catch {
    return null;
  }
}
