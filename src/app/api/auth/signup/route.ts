import { NextResponse } from "next/server";
import { createAccount, DEMO_EMAIL, passwordSignIn, setSession } from "@/lib/auth";
import { authEnabled } from "@/lib/session";

// Body: { email, password }. The account is ready at once; no confirmation email.
export async function POST(req: Request) {
  if (!authEnabled()) return NextResponse.json({ error: "Accounts need Supabase. Add SUPABASE_URL and SUPABASE_SECRET_KEY." }, { status: 501 });
  const body = await req.json().catch(() => ({}));
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  if (email === DEMO_EMAIL) return NextResponse.json({ error: "Use the demo button for the demo account." }, { status: 400 });
  if (password.length < 8) return NextResponse.json({ error: "Use at least 8 characters for your password." }, { status: 400 });
  const created = await createAccount(email, password);
  if (created === "exists") return NextResponse.json({ error: "There's already an account with this email. Log in instead." }, { status: 409 });
  if (created !== "ok") return NextResponse.json({ error: created }, { status: 400 });
  const user = await passwordSignIn(email, password);
  if (!user) return NextResponse.json({ error: "Your account was created. Log in to continue." }, { status: 500 });
  return setSession(NextResponse.json({ ok: true }), user);
}
