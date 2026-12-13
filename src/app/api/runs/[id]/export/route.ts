import { ANGLES, PLATFORM_LABEL, postKey } from "@/lib/types";
import { hostname, tidy } from "@/lib/format";
import { readRun } from "@/lib/access";

// Download a run as Markdown: the posts first, then the buyer intent behind them.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const run = /^[a-z0-9-]+$/.test(id) ? await readRun(id) : null;
  if (!run) return new Response("Run not found", { status: 404 });
  const ev = new Map((run.evidence ?? []).map((e) => [e.id, e]));
  const name = run.brief?.name ?? hostname(run.input.productUrl);
  const posts = (run.posts ?? []).filter((p) => !p.rejected);
  const out: string[] = [
    `# ${name}: content`,
    "",
    `Feature: ${run.input.feature}`,
    `Buyer: ${run.input.buyer}`,
    `Run: ${new Date(run.createdAt).toISOString().slice(0, 16).replace("T", " ")} UTC, ${run.evidence?.length ?? 0} conversations, ${run.credits} Olostep credits`,
    "",
  ];
  if (run.abstainReason) out.push(`> No posts: ${run.abstainReason}`, "");

  if (posts.length) out.push("## Posts", "");
  posts.forEach((p, i) => {
    const story = run.stories?.find((s) => s.id === p.storyId);
    const cluster = run.clusters?.find((c) => c.id === story?.clusterId);
    out.push(`### Post ${i + 1} (${postKey(p)}): ${ANGLES[p.angle ?? "story"].label}`, "");
    if (cluster) out.push(`Based on: ${tidy(cluster.pain)} (${cluster.people} people)`, "");
    out.push("**X**", "", p.x, "", p.link, "", "**LinkedIn**", "", p.linkedin, "", p.link, "");
  });

  if (run.stories?.length) out.push("## Buyer intent", "");
  for (const s of run.stories ?? []) {
    const cluster = run.clusters?.find((c) => c.id === s.clusterId);
    out.push(`### ${cluster ? tidy(cluster.pain) : s.title}`, "");
    out.push(`- Who: ${tidy(s.persona)}`, `- Situation: ${tidy(s.situation)}`, `- What they tried: ${tidy(s.tried)}`, `- What broke: ${tidy(s.broke)}`, `- With ${name}: ${tidy(s.resolution)}`, "");
    if (cluster) {
      out.push(`What people said (${cluster.people} people):`, "");
      for (const q of cluster.quotes.filter((q) => q.verified)) {
        const e = ev.get(q.evidenceId);
        out.push(`> ${q.quote}`, `> ${e ? `[${e.platform === "web" ? hostname(e.url) : (e.author ?? PLATFORM_LABEL[e.platform])}](${e.url})` : ""}`, "");
      }
    }
    for (const c of s.checks) out.push(`Claim check (${c.verdict}): ${c.claim}${c.sources[0] ? ` ([source](${c.sources[0]}))` : ""}`, "");
  }
  return new Response(out.join("\n"), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="orbio-${run.id}.md"`,
    },
  });
}
