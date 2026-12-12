import fs from "node:fs";
import { NextResponse } from "next/server";
import { loadRun } from "@/lib/store";
import { startVideo, videoPath, videoStatus } from "@/lib/video";

type Ctx = { params: Promise<{ id: string; story: string }> };
const valid = (id: string, story: string) => /^[a-z0-9-]+$/.test(id) && /^S\d+$/.test(story);

// GET: status as JSON, or the MP4 itself with ?file=1 (add &download=1 to save it).
export async function GET(req: Request, ctx: Ctx) {
  const { id, story } = await ctx.params;
  if (!valid(id, story)) return new Response("Not found", { status: 404 });
  const q = new URL(req.url).searchParams;
  if (!q.get("file")) return NextResponse.json(videoStatus(id, story));
  const file = videoPath(id, story);
  if (!fs.existsSync(file)) return new Response("Not rendered yet", { status: 404 });
  return new Response(fs.readFileSync(file), {
    headers: {
      "Content-Type": "video/mp4",
      "Cache-Control": "no-store",
      ...(q.get("download") ? { "Content-Disposition": `attachment; filename="orbio-${id}-${story.toLowerCase()}.mp4"` } : {}),
    },
  });
}

// POST: render (or re-render) the video in the background.
export async function POST(_req: Request, ctx: Ctx) {
  const { id, story } = await ctx.params;
  const run = valid(id, story) ? await loadRun(id) : null;
  if (!run?.posts?.some((p) => p.storyId === story)) return NextResponse.json({ error: "No post for this story" }, { status: 404 });
  startVideo(run, story);
  return NextResponse.json(videoStatus(id, story));
}
