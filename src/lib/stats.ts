import type { Platform, Run } from "./types";

export function quoteStats(run: Run) {
  const quotes = (run.clusters ?? []).flatMap((c) => c.quotes);
  return { total: quotes.length, verified: quotes.filter((q) => q.verified).length };
}

export function overview(runs: Run[]) {
  const posts = runs.flatMap((r) => (r.posts ?? []).map((p) => ({ run: r, post: p })));
  const quotes = runs.map(quoteStats).reduce((a, b) => ({ total: a.total + b.total, verified: a.verified + b.verified }), { total: 0, verified: 0 });
  const platforms: Partial<Record<Platform, number>> = {};
  for (const r of runs) for (const e of r.evidence ?? []) platforms[e.platform] = (platforms[e.platform] ?? 0) + 1;
  const drafted = runs.reduce((n, r) => n + Object.keys(r.postiz ?? {}).length, 0);
  return {
    runs: runs.length,
    stories: runs.reduce((n, r) => n + (r.stories?.length ?? 0), 0),
    postsReady: posts.filter((p) => !p.post.rejected).length,
    postsHeld: posts.filter((p) => p.post.rejected).length,
    drafted,
    conversations: runs.reduce((n, r) => n + (r.evidence?.length ?? 0), 0),
    credits: runs.reduce((n, r) => n + r.credits, 0),
    olostepCalls: runs.reduce((n, r) => n + (r.olostep ? Object.values(r.olostep).reduce((a, b) => a + b, 0) : 0), 0),
    quotes,
    platforms,
  };
}
