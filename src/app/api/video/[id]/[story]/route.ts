import fs from "node:fs";
import { NextResponse } from "next/server";
import { readRun } from "@/lib/access";
import { findPost, POST_KEY } from "@/lib/types";
import { canRenderVideo, startVideo, videoOptions, videoPath, videoStatus } from "@/lib/video";

type Ctx = { params: Promise<{ id: string; story: string }> };
const valid = (id: string, story: string) => /^[a-z0-9-]+$/.test(id) && POST_KEY.test(story);

// Every call takes the video's options: ?theme=clean|ink|blue|paper&deck=story|voices|breakdown&sound=none|calm|pulse|bright
// GET: status as JSON, or the MP4 itself with &file=1 (add &download=1 to save it).
export async function GET(req: Request, ctx: Ctx) {
  const { id, story } = await ctx.params;
  if (!valid(id, story)) return new Response("Not found", { status: 404 });
  if (!canRenderVideo()) return NextResponse.json({ status: "unavailable" });
  const q = new URL(req.url).searchParams;
  const o = videoOptions(q);
  if (!q.get("file")) return NextResponse.json(videoStatus(id, story, o));
  const file = videoPath(id, story, o);
  if (!fs.existsSync(file)) return new Response("Not rendered yet", { status: 404 });
  return new Response(fs.readFileSync(file), {
    headers: {
      "Content-Type": "video/mp4",
      "Cache-Control": "no-store",
      ...(q.get("download") ? { "Content-Disposition": `attachment; filename="orbio-${id}-${story.toLowerCase()}-${o.deck}-${o.theme}.mp4"` } : {}),
    },
  });
}

// POST: render (or re-render) the video in the background.
export async function POST(req: Request, ctx: Ctx) {
  const { id, story } = await ctx.params;
  if (!canRenderVideo()) return NextResponse.json({ status: "unavailable" }, { status: 501 });
  const run = valid(id, story) ? await readRun(id) : null;
  if (!run || !findPost(run, story)) return NextResponse.json({ error: "Post not found" }, { status: 404 });
  const o = videoOptions(new URL(req.url).searchParams);
  startVideo(run, story, o);
  return NextResponse.json(videoStatus(id, story, o));
}
