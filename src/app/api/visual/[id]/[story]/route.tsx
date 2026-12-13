import { readRun } from "@/lib/access";
import { isDeck, isLayout, isTheme, renderSlide, renderVisual, SIZES, slideCount, storyData, type VisualSize } from "@/lib/visuals";

// GET ?kind=quote|proof|fix|comment|slide&size=landscape|square|portrait&theme=clean|ink|blue|paper
//     For slides: &deck=story|voices|breakdown&n=<slide index>
export async function GET(req: Request, ctx: { params: Promise<{ id: string; story: string }> }) {
  const { id, story } = await ctx.params;
  const run = /^[a-z0-9-]+$/.test(id) ? await readRun(id) : null;
  const d = run ? storyData(run, story) : null;
  if (!d) return new Response("Not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const size = (q.get("size") ?? "landscape") as VisualSize;
  if (!(size in SIZES)) return new Response("Unknown size", { status: 400 });
  const theme = q.get("theme") ?? "clean";
  if (!isTheme(theme)) return new Response("Unknown style", { status: 400 });
  const kind = q.get("kind") ?? "quote";
  if (kind === "slide") {
    const deck = q.get("deck") ?? "story";
    if (!isDeck(deck)) return new Response("Unknown deck", { status: 400 });
    const n = Number(q.get("n") ?? 0);
    if (!Number.isInteger(n) || n < 0 || n >= slideCount(d, deck)) return new Response("Unknown slide", { status: 400 });
    return renderSlide(d, n, size === "landscape" ? "portrait" : size, theme, deck);
  }
  if (!isLayout(kind)) return new Response("Unknown kind", { status: 400 });
  return renderVisual(d, kind, size, theme);
}
