import { readRun } from "@/lib/access";
import { renderVisual, storyData } from "@/lib/visuals";

// The default image card: the quote visual at 16:9. Kept for existing links.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; story: string }> }) {
  const { id, story } = await ctx.params;
  const run = /^[a-z0-9-]+$/.test(id) ? await readRun(id) : null;
  const d = run ? storyData(run, story) : null;
  if (!d) return new Response("Not found", { status: 404 });
  return renderVisual(d, "quote", "landscape");
}
