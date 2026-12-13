import { NextResponse } from "next/server";
import { z } from "zod";
import { channels, deliveryFor, deliveryKey } from "@/lib/postiz";
import { readRun } from "@/lib/access";
import { getSession } from "@/lib/auth";
import { deliver } from "@/lib/delivery";
import { changeRun } from "@/lib/store";
import { getSettings } from "@/lib/user-settings";

export async function GET() {
  const session = await getSession();
  const account = session && !session.demo ? (await getSettings(session.uid)).postiz : undefined;
  return NextResponse.json({ configured: true, demo: !account, integrations: Object.values(channels), live: account?.channels.map((c) => c.name) ?? [] });
}

const target = z.object({
  runId: z.string().regex(/^[a-z0-9-]+$/),
  postId: z.string().min(1),
  integrationId: z.enum([channels.x.id, channels.linkedin.id]),
});
const action = target.extend({
  type: z.enum(["draft", "schedule", "publish"]),
  date: z.iso.datetime({ offset: true }).optional(),
  fromPlanner: z.boolean().optional(),
});
const failure = (error: string, status = 400) => NextResponse.json({ error }, { status });

export async function POST(req: Request) {
  const parsed = action.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return failure("Check the post, channel and date.");
  const { runId, postId, integrationId, type, date, fromPlanner } = parsed.data;
  const net = integrationId === channels.x.id ? "x" : "linkedin";
  if (!(await readRun(runId))) return failure("Run not found.", 404);
  const session = await getSession();
  // The shared demo account always uses the demo. Other accounts use their own Postiz once connected.
  const account = session && !session.demo ? (await getSettings(session.uid)).postiz : undefined;
  const r = await deliver({ runId, postId, net, type, publishAt: type === "schedule" && date ? Date.parse(date) : undefined, fromPlanner, account });
  if ("error" in r) return failure(r.error, r.status);
  return NextResponse.json({ ok: true, demo: !r.entry.live, entry: r.entry });
}

export async function DELETE(req: Request) {
  const parsed = target.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return failure("Check the post and channel.");
  const { runId, postId, integrationId } = parsed.data;
  const net = integrationId === channels.x.id ? "x" : "linkedin";
  if (!(await readRun(runId))) return failure("Run not found.", 404);
  const result = await changeRun<NextResponse>(runId, (run) => {
    const entry = deliveryFor(run, postId, net);
    if (!entry) return { result: failure("Planner entry not found.", 404) };
    delete run.postiz![deliveryKey(postId, net)];
    // A post sent to the account's own Postiz stays there; Orbio only removes its planner entry.
    return { action: "save", result: NextResponse.json({ ok: true, demo: !entry.live, note: entry.live ? `Removed from Orbio. Delete it in Postiz (${entry.live}) too.` : undefined }) };
  });
  return result ?? failure("Run not found.", 404);
}
