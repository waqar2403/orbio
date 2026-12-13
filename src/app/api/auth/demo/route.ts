import { NextResponse } from "next/server";
import { demoSignIn, setSession } from "@/lib/auth";
import { authEnabled } from "@/lib/session";

// The login page posts a plain form before its JavaScript loads: answer that with a redirect.
const fromForm = (req: Request) => !(req.headers.get("content-type") ?? "").includes("application/json");
const goTo = (path: string) => new NextResponse(null, { status: 303, headers: { Location: path } });

// One click into the shared demo account, which holds the sample research.
export async function POST(req: Request) {
  const form = fromForm(req);
  if (!authEnabled()) return form ? goTo("/dashboard") : NextResponse.json({ ok: true });
  const user = await demoSignIn();
  if (!user) {
    return form ? goTo("/login") : NextResponse.json({ error: "The demo account isn't available right now. Try again." }, { status: 503 });
  }
  return setSession(form ? goTo("/dashboard") : NextResponse.json({ ok: true }), user);
}
