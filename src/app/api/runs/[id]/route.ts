import { NextResponse } from "next/server";
import { X_LIMIT, xLength } from "@/lib/format";
import { changeRun, loadRun } from "@/lib/store";

const failure = (error: string, status: number) => ({ result: NextResponse.json({ error }, { status }) });
const valid = (id: string) => /^[a-z0-9-]+$/.test(id);

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const run = valid(id) ? await loadRun(id) : null;
  if (!run) return NextResponse.json({ error: "Run not found" }, { status: 404 });
  return NextResponse.json(run);
}

// Edit a post's text or its media. Body: { storyId, x?, linkedin?, media? }
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const result = await changeRun<NextResponse>(id, (run) => {
    if (run.status === "running") return failure("Wait for the run to finish", 409);
    const post = run.posts?.find((p) => p.storyId === body.storyId);
    if (!post) return failure("Post not found", 404);
    if (typeof body.x === "string") {
      const x = body.x.trim();
      if (!x) return failure("The X post can't be empty", 400);
      if (xLength(x) > X_LIMIT) return failure(`The X post is ${xLength(x)} characters with the link. The limit is ${X_LIMIT}.`, 400);
      post.x = x;
    }
    if (typeof body.linkedin === "string") {
      const li = body.linkedin.trim();
      if (!li) return failure("The LinkedIn post can't be empty", 400);
      if (li.length > 3000) return failure("LinkedIn posts are limited to 3,000 characters", 400);
      post.linkedin = li;
    }
    if (body.media !== undefined) {
      const kinds = ["quote", "proof", "carousel", "video"];
      const sizes = ["landscape", "square", "portrait"];
      const m = body.media;
      if (!m || !kinds.includes(m.kind) || (m.size !== undefined && !sizes.includes(m.size))) return failure("Unknown media choice", 400);
      post.media = { kind: m.kind, ...(m.size ? { size: m.size } : {}) };
    } else {
      post.editedAt = Date.now();
    }
    return { action: "save", result: NextResponse.json({ ok: true, post }) };
  });
  return result ?? NextResponse.json({ error: "Run not found" }, { status: 404 });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const result = await changeRun<NextResponse>(id, (run) => {
    if (run.status === "running") return failure("A running run can't be deleted", 409);
    return { action: "delete", result: NextResponse.json({ ok: true }) };
  });
  return result ?? NextResponse.json({ error: "Run not found" }, { status: 404 });
}
