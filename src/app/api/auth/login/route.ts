import { NextResponse } from "next/server";
import { passwordSignIn, setSession } from "@/lib/auth";
import { authEnabled } from "@/lib/session";

// Body: { email, password }
export async function POST(req: Request) {
  if (!authEnabled()) return NextResponse.json({ error: "Accounts need Supabase. Add SUPABASE_URL and SUPABASE_SECRET_KEY." }, { status: 501 });
  const { email, password } = await req.json().catch(() => ({}));
  if (typeof email !== "string" || typeof password !== "string" || !email.trim() || !password) {
    return NextResponse.json({ error: "Enter your email and password." }, { status: 400 });
  }
  const user = await passwordSignIn(email.trim().toLowerCase(), password);
  if (!user) return NextResponse.json({ error: "That email and password don't match an account." }, { status: 401 });
  return setSession(NextResponse.json({ ok: true }), user);
}
