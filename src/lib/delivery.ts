import "server-only";
import { deliveryFor, deliveryKey, deliveryStatus } from "./postiz";
import { channelFor, createPost, uploadImage } from "./postiz-live";
import { changeRun, loadRun } from "./store";
import { findPost, postNets, type DemoDelivery, type Net } from "./types";
import type { PostizAccount } from "./user-settings";
import { isLayout, renderVisual, storyData } from "./visuals";

// Sends one post to Postiz: the account's own Postiz when it has a channel for the network, otherwise the demo.
// Used by the editor, the planner and the auto-schedule agent.

export type SendType = "draft" | "schedule" | "publish";
type Result = { ok: true; entry: DemoDelivery } | { error: string; status: number };
const fail = (error: string, status = 400): Result => ({ error, status });

export async function deliver(o: { runId: string; postId: string; net: Net; type: SendType; publishAt?: number; fromPlanner?: boolean; account?: PostizAccount }): Promise<Result> {
  const run = await loadRun(o.runId);
  if (!run) return fail("Run not found.", 404);
  const check = (at: number): Result | null => {
    if (run.status === "running") return fail("Wait for the research to finish.", 409);
    const post = findPost(run, o.postId);
    if (!post) return fail("Post not found.", 404);
    if (post.rejected) return fail("This post was held back.");
    if (!postNets(post).includes(o.net)) return fail(`This post is for ${postNets(post)[0] === "x" ? "X" : "LinkedIn"} only.`);
    const current = deliveryFor(run, o.postId, o.net);
    if (o.fromPlanner && !current) return fail("This entry has been removed.", 404);
    if (current && deliveryStatus(current, at) === "published") return fail("Remove the published entry before sending it again.", 409);
    if (o.type === "schedule" && (!o.publishAt || o.publishAt <= at)) return fail("Pick a time in the future.");
    return null;
  };
  const early = check(Date.now());
  if (early) return early;

  const post = findPost(run, o.postId)!;
  // Planner actions keep the saved snapshot. Sending from the editor uses the latest copy.
  const snapshot = o.fromPlanner ? deliveryFor(run, o.postId, o.net) : undefined;
  const content = snapshot?.content ?? `${post[o.net]}\n\n${post.link}`;
  const media = snapshot?.media ?? post.media ?? { kind: "quote" };

  // The account's own Postiz: upload the image, then create the post there.
  let live: string | undefined;
  const channel = o.account && channelFor(o.account, o.net);
  if (o.account && channel) {
    try {
      const images = [];
      const d = storyData(run, o.postId);
      if (d && isLayout(media.kind)) {
        const png = await (await renderVisual(d, media.kind, media.size ?? (o.net === "x" ? "landscape" : "square"), media.theme ?? "clean")).arrayBuffer();
        images.push(await uploadImage(o.account, png, `${o.postId}-${media.kind}.png`));
      }
      await createPost(o.account, {
        channel,
        content,
        images,
        type: o.type === "publish" ? "now" : o.type,
        date: new Date(o.publishAt ?? Date.now()).toISOString(),
      });
      live = channel.name;
    } catch (e) {
      return fail(e instanceof Error ? e.message : "Postiz didn't take the post.", 502);
    }
  }

  const saved = await changeRun<Result>(o.runId, (r) => {
    const entry: DemoDelivery = {
      net: o.net,
      at: Date.now(),
      status: o.type === "schedule" ? "scheduled" : o.type === "publish" ? "published" : "draft",
      publishAt: o.type === "schedule" ? o.publishAt : undefined,
      content,
      media,
      ...(live ? { live } : {}),
    };
    r.postiz ??= {};
    r.postiz[deliveryKey(o.postId, o.net)] = entry;
    return { action: "save", result: { ok: true, entry } };
  });
  return saved ?? fail("Run not found.", 404);
}
