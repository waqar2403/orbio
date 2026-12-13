import { NextResponse } from "next/server";
import { X_LIMIT, xLength } from "@/lib/format";
import { readRun } from "@/lib/access";
import { getSession } from "@/lib/auth";
import { changeRun } from "@/lib/store";
import { DECKS, findPost, SOUNDS, THEMES } from "@/lib/types";

const failure = (error: string, status: number) => ({ result: NextResponse.json({ error }, { status }) });
const valid = (id: string) => /^[a-z0-9-]+$/.test(id);

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const run = valid(id) ? await readRun(id) : null;
  if (!run) return NextResponse.json({ error: "Run not found" }, { status: 404 });
  return NextResponse.json(run);
}

// Edit a post's text or its media. Body: { postId, x?, linkedin?, media? }
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  if (!valid(id) || !(await readRun(id))) return NextResponse.json({ error: "Run not found" }, { status: 404 });
  const result = await changeRun<NextResponse>(id, (run) => {
    if (run.status === "running") return failure("Wait for the run to finish", 409);
    const post = typeof body.postId === "string" ? findPost(run, body.postId) : undefined;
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
      const kinds = ["quote", "proof", "fix", "comment", "carousel", "video"];
      const sizes = ["landscape", "square", "portrait"];
      const m = body.media;
      const known = (v: unknown, list: object) => v === undefined || (typeof v === "string" && v in list);
      if (!m || !kinds.includes(m.kind) || (m.size !== undefined && !sizes.includes(m.size)) || !known(m.theme, THEMES) || !known(m.deck, DECKS) || !known(m.sound, SOUNDS)) {
        return failure("Unknown media choice", 400);
      }
      post.media = {
        kind: m.kind,
        ...(m.size ? { size: m.size } : {}),
        ...(m.theme ? { theme: m.theme } : {}),
        ...(m.deck ? { deck: m.deck } : {}),
        ...(m.sound ? { sound: m.sound } : {}),
      };
    } else {
      post.editedAt = Date.now();
    }
    return { action: "save", result: NextResponse.json({ ok: true, post }) };
  });
  return result ?? NextResponse.json({ error: "Run not found" }, { status: 404 });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  if (!valid(id) || !(await readRun(id))) return NextResponse.json({ error: "Run not found" }, { status: 404 });
  const demo = !!(await getSession())?.demo;
  const result = await changeRun<NextResponse>(id, (run) => {
    // Visitors on the shared demo account can delete research they ran, but not the sample research.
    if (demo && run.sample) return failure("Sample research can't be deleted on the demo account. Create an account to manage your own.", 403);
    if (run.status === "running") return failure("Wait for the research to finish before deleting it.", 409);
    return { action: "delete", result: NextResponse.json({ ok: true }) };
  });
  return result ?? NextResponse.json({ error: "Run not found" }, { status: 404 });
}
