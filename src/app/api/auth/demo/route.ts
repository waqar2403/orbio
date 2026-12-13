import { NextResponse } from "next/server";
import { demoSignIn, setSession } from "@/lib/auth";
import { authEnabled } from "@/lib/session";

// One click into the shared demo account, which holds the sample research.
export async function POST() {
  if (!authEnabled()) return NextResponse.json({ ok: true });
  const user = await demoSignIn();
  if (!user) return NextResponse.json({ error: "The demo account isn't available right now. Try again." }, { status: 503 });
  return setSession(NextResponse.json({ ok: true }), user);
}
