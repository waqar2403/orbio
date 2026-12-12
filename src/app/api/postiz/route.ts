import { NextResponse } from "next/server";
import { z } from "zod";
import { channels, deliveryFor, deliveryKey, deliveryStatus } from "@/lib/postiz";
import { changeRun } from "@/lib/store";
import type { DemoDelivery } from "@/lib/types";

export function GET() {
  return NextResponse.json({ configured: true, demo: true, integrations: Object.values(channels) });
}

const target = z.object({
  runId: z.string().regex(/^[a-z0-9-]+$/),
  storyId: z.string().min(1),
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
  const { runId, storyId, integrationId, type, date, fromPlanner } = parsed.data;
  const net = integrationId === channels.x.id ? "x" : "linkedin";

  const result = await changeRun<NextResponse>(runId, (run) => {
    if (run.status === "running") return { result: failure("Wait for the research to finish.", 409) };
    const post = run.posts?.find((p) => p.storyId === storyId);
    if (!post) return { result: failure("Post not found.", 404) };
    if (post.rejected) return { result: failure("This post was held back.") };

    const at = Date.now();
    const current = deliveryFor(run, storyId, net);
    if (fromPlanner && !current) return { result: failure("This entry has been removed.", 404) };
    if (current && deliveryStatus(current, at) === "published") {
      return { result: failure("Remove the published demo entry before sending it again.", 409) };
    }
    const publishAt = type === "schedule" && date ? Date.parse(date) : undefined;
    if (type === "schedule" && (!publishAt || publishAt <= at)) {
      return { result: failure("Pick a time in the future.") };
    }

    // Planner actions keep the saved snapshot. Sending from the editor uses the latest copy.
    const snapshot = fromPlanner ? current : undefined;
    const entry: DemoDelivery = {
      net,
      at,
      status: type === "schedule" ? "scheduled" : type === "publish" ? "published" : "draft",
      publishAt,
      content: snapshot?.content ?? `${post[net]}\n\n${post.link}`,
      media: snapshot?.media ?? post.media ?? { kind: "quote" },
    };
    run.postiz ??= {};
    run.postiz[deliveryKey(storyId, net)] = entry;
    return { action: "save", result: NextResponse.json({ ok: true, demo: true, entry }) };
  });
  return result ?? failure("Run not found.", 404);
}

export async function DELETE(req: Request) {
  const parsed = target.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return failure("Check the post and channel.");
  const { runId, storyId, integrationId } = parsed.data;
  const net = integrationId === channels.x.id ? "x" : "linkedin";
  const result = await changeRun<NextResponse>(runId, (run) => {
    if (!deliveryFor(run, storyId, net)) return { result: failure("Planner entry not found.", 404) };
    delete run.postiz![deliveryKey(storyId, net)];
    return { action: "save", result: NextResponse.json({ ok: true, demo: true }) };
  });
  return result ?? failure("Run not found.", 404);
}
