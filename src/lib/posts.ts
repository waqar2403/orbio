import { hostname } from "./format";
import { postProfiles } from "./post-profiles";
import { deliveryFor } from "./postiz";
import type { Platform, Run } from "./types";

// Keep the run ID as the grouping key even for repeated research on the same product.
export function postGroups(runs: Run[]) {
  return runs.flatMap((r) => {
    const posts = (r.posts ?? []).filter((post) => !post.rejected);
    if (!posts.length || r.status === "running") return [];
    const ev = new Map((r.evidence ?? []).map((e) => [e.id, e]));
    const domain = hostname(r.input.productUrl);
    const product = r.brief?.name ?? domain;
    const profiles = postProfiles(r.input.productUrl);
    const items = posts.map((p) => {
      const story = r.stories?.find((s) => s.id === p.storyId);
      const cluster = r.clusters?.find((c) => c.id === story?.clusterId);
      const sources = (cluster?.quotes ?? [])
        .filter((q) => q.verified)
        .map((q) => ev.get(q.evidenceId)?.platform)
        .filter((x): x is Platform => !!x);
      return {
        key: `${r.id}-${p.storyId}`,
        runId: r.id,
        storyId: p.storyId,
        product,
        domain,
        profiles,
        storyTitle: story?.title ?? p.cardHeadline,
        people: cluster?.people ?? 0,
        sources,
        x: p.x,
        linkedin: p.linkedin,
        link: p.link,
        headline: p.cardHeadline,
        media: p.media,
        deliveries: { x: deliveryFor(r, p.storyId, "x"), linkedin: deliveryFor(r, p.storyId, "linkedin") },
      };
    });
    return [{ id: r.id, product, feature: r.input.feature, createdAt: r.createdAt, items }];
  });
}

export type PostGroup = ReturnType<typeof postGroups>[number];
export type PostItem = PostGroup["items"][number];
