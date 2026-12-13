import { PDFDocument } from "pdf-lib";
import { readRun } from "@/lib/access";
import { isDeck, isTheme, renderSlide, slideCount, storyData } from "@/lib/visuals";

// The carousel as one PDF: LinkedIn shows a PDF upload as a swipeable document post.
// GET ?theme=clean|ink|blue|paper&deck=story|voices|breakdown
export async function GET(req: Request, ctx: { params: Promise<{ id: string; story: string }> }) {
  const { id, story } = await ctx.params;
  const run = /^[a-z0-9-]+$/.test(id) ? await readRun(id) : null;
  const d = run ? storyData(run, story) : null;
  if (!d) return new Response("Not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  const theme = q.get("theme") ?? "clean";
  const deck = q.get("deck") ?? "story";
  if (!isTheme(theme) || !isDeck(deck)) return new Response("Unknown style or deck", { status: 400 });
  const pdf = await PDFDocument.create();
  pdf.setTitle(d.headline);
  for (let i = 0; i < slideCount(d, deck); i++) {
    const png = await pdf.embedPng(await (await renderSlide(d, i, "portrait", theme, deck)).arrayBuffer());
    pdf.addPage([png.width, png.height]).drawImage(png, { x: 0, y: 0, width: png.width, height: png.height });
  }
  return new Response(Buffer.from(await pdf.save()), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="orbio-${id}-${story.toLowerCase()}-${deck}-carousel.pdf"` },
  });
}
