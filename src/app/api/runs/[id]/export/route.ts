import { PLATFORM_LABEL } from "@/lib/types";
import { hostname, tidy } from "@/lib/format";
import { loadRun } from "@/lib/store";

// Download a run as Markdown: stories, evidence and posts.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const run = /^[a-z0-9-]+$/.test(id) ? await loadRun(id) : null;
  if (!run) return new Response("Run not found", { status: 404 });
  const ev = new Map((run.evidence ?? []).map((e) => [e.id, e]));
  const name = run.brief?.name ?? hostname(run.input.productUrl);
  const out: string[] = [
    `# ${name}: buyer research`,
    "",
    `Feature: ${run.input.feature}`,
    `Buyer: ${run.input.buyer}`,
    `Run: ${new Date(run.createdAt).toISOString().slice(0, 16).replace("T", " ")} UTC, ${run.evidence?.length ?? 0} conversations, ${run.credits} Olostep credits`,
    "",
  ];
  if (run.abstainReason) out.push(`> No posts: ${run.abstainReason}`, "");
  (run.stories ?? []).forEach((s, i) => {
    const post = run.posts?.find((p) => p.storyId === s.id);
    const cluster = run.clusters?.find((c) => c.id === s.clusterId);
    out.push(`## Story ${i + 1}: ${s.title}`, "");
    out.push(`- Who: ${tidy(s.persona)}`, `- Situation: ${tidy(s.situation)}`, `- What they tried: ${tidy(s.tried)}`, `- What broke: ${tidy(s.broke)}`, `- With ${name}: ${tidy(s.resolution)}`, "");
    if (cluster) {
      out.push(`### What people said (${cluster.people} people)`, "");
      for (const q of cluster.quotes.filter((q) => q.verified)) {
        const e = ev.get(q.evidenceId);
        out.push(`> ${q.quote}`, `> ${e ? `[${e.author ?? PLATFORM_LABEL[e.platform]}](${e.url})` : ""}`, "");
      }
    }
    for (const c of s.checks) out.push(`Claim check (${c.verdict}): ${c.claim}${c.sources[0] ? ` ([source](${c.sources[0]}))` : ""}`, "");
    if (post) {
      out.push("### X", "", post.x, "", post.link, "", "### LinkedIn", "", post.linkedin, "", post.link, "");
      if (post.rejected) out.push(`> Held back: ${post.rejected}`, "");
    }
  });
  return new Response(out.join("\n"), {
    headers: {
      "Content-Type": "text/markdown; charset=utf-8",
      "Content-Disposition": `attachment; filename="orbio-${run.id}.md"`,
    },
  });
}
