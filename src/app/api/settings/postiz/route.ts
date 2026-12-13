import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { listChannels } from "@/lib/postiz-live";
import { getSettings, saveSettings } from "@/lib/user-settings";

// Connect or disconnect the account's own Postiz. The key is checked against Postiz before it's saved,
// and it never goes back to the browser.

const view = (p?: { url?: string; channels: { name: string; identifier: string; picture?: string }[] }) =>
  p ? { connected: true, url: p.url ?? "", channels: p.channels.map(({ name, identifier, picture }) => ({ name, identifier, picture })) } : { connected: false };

export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Log in to continue." }, { status: 401 });
  if (session.demo) return NextResponse.json({ connected: false, demo: true });
  return NextResponse.json(view((await getSettings(session.uid)).postiz));
}

export async function PUT(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Log in to continue." }, { status: 401 });
  if (session.demo) return NextResponse.json({ error: "Create an account to connect your own Postiz." }, { status: 403 });
  const body = await req.json().catch(() => ({}));
  const key = String(body.key ?? "").trim();
  const url = String(body.url ?? "").trim();
  if (key.length < 8) return NextResponse.json({ error: "Paste your Postiz API key. It's under Settings in Postiz." }, { status: 400 });
  if (url && !/^https:\/\/\S+$/.test(url)) return NextResponse.json({ error: "A self-hosted Postiz address must start with https://" }, { status: 400 });
  try {
    const channels = await listChannels({ key, url: url || undefined });
    const usable = channels.filter((c) => ["x", "linkedin", "linkedin-page"].includes(c.identifier));
    if (!usable.length) return NextResponse.json({ error: "That Postiz account has no X or LinkedIn channel yet. Add one in Postiz, then connect again." }, { status: 400 });
    const saved = await saveSettings(session.uid, { postiz: { key, url: url || undefined, channels: usable } });
    return NextResponse.json(view(saved.postiz));
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Couldn't reach Postiz." }, { status: 400 });
  }
}

export async function DELETE() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Log in to continue." }, { status: 401 });
  if (session.demo) return NextResponse.json({ error: "Not available on the demo account." }, { status: 403 });
  await saveSettings(session.uid, { postiz: undefined });
  return NextResponse.json({ connected: false });
}
