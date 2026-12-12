import { NextResponse } from "next/server";
import fs from "node:fs";
import { createPost, listIntegrations, postizConfigured, uploadFile } from "@/lib/postiz";
import { videoPath } from "@/lib/video";
import { renderSlide, renderVisual, slideCount, storyData } from "@/lib/visuals";
import { loadRun, saveRun } from "@/lib/store";

export async function GET() {
  if (!postizConfigured()) return NextResponse.json({ configured: false, integrations: [] });
  try {
    const list = await listIntegrations();
    return NextResponse.json({
      configured: true,
      integrations: list.filter((i) => !i.disabled).map((i) => ({ id: i.id, name: i.name, identifier: i.identifier })),
    });
  } catch (e) {
    return NextResponse.json({ configured: true, integrations: [], error: (e as Error).message });
  }
}

export async function POST(req: Request) {
  const { runId, storyId, integrationId, type, date } = await req.json().catch(() => ({}));
  const run = typeof runId === "string" && /^[a-z0-9-]+$/.test(runId) ? loadRun(runId) : null;
  const post = run?.posts?.find((p) => p.storyId === storyId);
  if (!run || !post) return NextResponse.json({ error: "Post not found" }, { status: 404 });
  if (post.rejected) return NextResponse.json({ error: "This post was held back. Fix it first." }, { status: 400 });
  try {
    const integration = (await listIntegrations()).find((i) => i.id === integrationId);
    if (!integration) return NextResponse.json({ error: "That Postiz channel isn't connected" }, { status: 400 });
    const isX = integration.identifier === "x";
    const content = `${isX ? post.x : post.linkedin}\n\n${post.link}`;
    // Attach the media chosen on the run page (the quote card by default).
    const d = storyData(run, post.storyId)!;
    const m = post.media ?? { kind: "quote" as const };
    const base = `orbio-${run.id}-${post.storyId.toLowerCase()}`;
    const media: { id: string; path: string }[] = [];
    if (m.kind === "video") {
      const file = videoPath(run.id, post.storyId);
      if (!fs.existsSync(file)) return NextResponse.json({ error: "Render the video first, on the run page" }, { status: 400 });
      media.push(await uploadFile(new Uint8Array(fs.readFileSync(file)).buffer, `${base}.mp4`, "video/mp4"));
    } else if (m.kind === "carousel") {
      const n = Math.min(slideCount(d), isX ? 4 : 9); // X allows 4 images
      for (let i = 0; i < n; i++) media.push(await uploadFile(await (await renderSlide(d, i)).arrayBuffer(), `${base}-${i + 1}.png`));
    } else {
      const size = m.size ?? (isX ? "landscape" : "portrait");
      media.push(await uploadFile(await (await renderVisual(d, m.kind, size)).arrayBuffer(), `${base}.png`));
    }
    const when = type === "schedule" && date ? new Date(date).toISOString() : new Date(Date.now() + 3600_000).toISOString();
    await createPost({ integration, content, media, carousel: m.kind === "carousel" && !isX, type: type === "schedule" ? "schedule" : "draft", date: when });
    run.postiz = run.postiz ?? {};
    run.postiz[`${post.storyId}:${integration.id}`] = {
      status: type === "schedule" ? `Scheduled for ${when}` : "Saved as draft",
      at: Date.now(),
      detail: `${integration.identifier}: ${integration.name}`,
    };
    saveRun(run);
    return NextResponse.json({ ok: true, status: run.postiz[`${post.storyId}:${integration.id}`].status });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}
