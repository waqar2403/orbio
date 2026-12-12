import { hostname } from "./format";
import type { Platform, Run } from "./types";
import type { PostItem } from "@/components/post-preview";

// Flatten runs into post items, newest run first.
export function postItems(runs: Run[]): PostItem[] {
  return runs.flatMap((r) => {
    const ev = new Map((r.evidence ?? []).map((e) => [e.id, e]));
    return (r.posts ?? []).map((p) => {
      const story = r.stories?.find((s) => s.id === p.storyId);
      const cluster = r.clusters?.find((c) => c.id === story?.clusterId);
      const sources = (cluster?.quotes ?? [])
        .filter((q) => q.verified)
        .map((q) => ev.get(q.evidenceId)?.platform)
        .filter((x): x is Platform => !!x);
      return {
        key: `${r.id}-${p.storyId}`,
        runId: r.id,
        product: r.brief?.name ?? hostname(r.input.productUrl),
        domain: hostname(r.input.productUrl),
        storyTitle: story?.title ?? p.cardHeadline,
        people: cluster?.people ?? 0,
        sources,
        x: p.x,
        linkedin: p.linkedin,
        link: p.link,
        card: `/api/card/${r.id}/${p.storyId}`,
        headline: p.cardHeadline,
        rejected: p.rejected,
        sent: Object.keys(r.postiz ?? {}).some((k) => k.startsWith(`${p.storyId}:`)),
        createdAt: r.createdAt,
      };
    });
  });
}
