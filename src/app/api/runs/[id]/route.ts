import { NextResponse } from "next/server";
import { X_LIMIT, xLength } from "@/lib/format";
import { deleteRun, loadRun, saveRun } from "@/lib/store";

const valid = (id: string) => /^[a-z0-9-]+$/.test(id);

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const run = valid(id) ? loadRun(id) : null;
  if (!run) return NextResponse.json({ error: "Run not found" }, { status: 404 });
  return NextResponse.json(run);
}

// Edit a post's text or its media. Body: { storyId, x?, linkedin?, media? }
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const run = valid(id) ? loadRun(id) : null;
  if (!run) return NextResponse.json({ error: "Run not found" }, { status: 404 });
  if (run.status === "running") return NextResponse.json({ error: "Wait for the run to finish" }, { status: 409 });
  const body = await req.json().catch(() => ({}));
  const post = run.posts?.find((p) => p.storyId === body.storyId);
  if (!post) return NextResponse.json({ error: "Post not found" }, { status: 404 });
  if (typeof body.x === "string") {
    const x = body.x.trim();
    if (!x) return NextResponse.json({ error: "The X post can't be empty" }, { status: 400 });
    if (xLength(x) > X_LIMIT) return NextResponse.json({ error: `The X post is ${xLength(x)} characters with the link. The limit is ${X_LIMIT}.` }, { status: 400 });
    post.x = x;
  }
  if (typeof body.linkedin === "string") {
    const li = body.linkedin.trim();
    if (!li) return NextResponse.json({ error: "The LinkedIn post can't be empty" }, { status: 400 });
    if (li.length > 3000) return NextResponse.json({ error: "LinkedIn posts are limited to 3,000 characters" }, { status: 400 });
    post.linkedin = li;
  }
  if (body.media !== undefined) {
    const kinds = ["quote", "proof", "carousel", "video"];
    const sizes = ["landscape", "square", "portrait"];
    const m = body.media;
    if (!m || !kinds.includes(m.kind) || (m.size !== undefined && !sizes.includes(m.size))) return NextResponse.json({ error: "Unknown media choice" }, { status: 400 });
    post.media = { kind: m.kind, ...(m.size ? { size: m.size } : {}) };
    saveRun(run);
    return NextResponse.json({ ok: true, post });
  }
  post.editedAt = Date.now();
  saveRun(run);
  return NextResponse.json({ ok: true, post });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const run = valid(id) ? loadRun(id) : null;
  if (!run) return NextResponse.json({ error: "Run not found" }, { status: 404 });
  if (run.status === "running") return NextResponse.json({ error: "A running run can't be deleted" }, { status: 409 });
  deleteRun(id);
  return NextResponse.json({ ok: true });
}
