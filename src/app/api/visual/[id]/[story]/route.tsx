import { loadRun } from "@/lib/store";
import { renderSlide, renderVisual, SIZES, slideCount, storyData, type VisualSize } from "@/lib/visuals";

// GET ?kind=quote|proof|slide&size=landscape|square|portrait&n=<slide index>
export async function GET(req: Request, ctx: { params: Promise<{ id: string; story: string }> }) {
  const { id, story } = await ctx.params;
  const run = /^[a-z0-9-]+$/.test(id) ? await loadRun(id) : null;
  const d = run ? storyData(run, story) : null;
  if (!d) return new Response("Not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const size = (q.get("size") ?? "landscape") as VisualSize;
  if (!(size in SIZES)) return new Response("Unknown size", { status: 400 });
  const kind = q.get("kind") ?? "quote";
  if (kind === "slide") {
    const n = Number(q.get("n") ?? 0);
    if (!Number.isInteger(n) || n < 0 || n >= slideCount(d)) return new Response("Unknown slide", { status: 400 });
    return renderSlide(d, n, size === "landscape" ? "portrait" : size);
  }
  if (kind !== "quote" && kind !== "proof") return new Response("Unknown kind", { status: 400 });
  return renderVisual(d, kind, size);
}
