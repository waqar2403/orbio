import { PDFDocument } from "pdf-lib";
import { loadRun } from "@/lib/store";
import { renderSlide, slideCount, storyData } from "@/lib/visuals";

// The carousel as one PDF: LinkedIn shows a PDF upload as a swipeable document post.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; story: string }> }) {
  const { id, story } = await ctx.params;
  const run = /^[a-z0-9-]+$/.test(id) ? await loadRun(id) : null;
  const d = run ? storyData(run, story) : null;
  if (!d) return new Response("Not found", { status: 404 });
  const pdf = await PDFDocument.create();
  pdf.setTitle(d.headline);
  for (let i = 0; i < slideCount(d); i++) {
    const png = await pdf.embedPng(await (await renderSlide(d, i)).arrayBuffer());
    pdf.addPage([png.width, png.height]).drawImage(png, { x: 0, y: 0, width: png.width, height: png.height });
  }
  return new Response(Buffer.from(await pdf.save()), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="orbio-${id}-${story.toLowerCase()}-carousel.pdf"` },
  });
}
