import { hostname } from "./format";
import { postProfiles } from "./post-profiles";
import { deliveryFor } from "./postiz";
import { postKey, postNets, type Platform, type Run } from "./types";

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
        key: `${r.id}-${postKey(p)}`,
        runId: r.id,
        postId: postKey(p),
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
        nets: postNets(p),
        deliveries: { x: deliveryFor(r, postKey(p), "x"), linkedin: deliveryFor(r, postKey(p), "linkedin") },
      };
    });
    const platforms = [...new Set((r.evidence ?? []).map((e) => e.platform))];
    return [{ id: r.id, product, domain, feature: r.input.feature, createdAt: r.createdAt, conversations: r.evidence?.length ?? 0, platforms, items }];
  });
}

export type PostGroup = ReturnType<typeof postGroups>[number];
export type PostItem = PostGroup["items"][number];
