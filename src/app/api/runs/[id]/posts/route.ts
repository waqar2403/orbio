import { NextResponse } from "next/server";
import { checkPost, nextPostNumber, opening, planSlots, usableStories } from "@/lib/content";
import { deadline } from "@/lib/limits";
import { provider } from "@/lib/llm";
import { readRun } from "@/lib/access";
import { changeRun } from "@/lib/store";
import { DEFAULT_TONES, parseTone, type Net, type Post, type ToneChoice } from "@/lib/types";

export const maxDuration = 300;
const MORE_POSTS_MAX = 5;


// More posts from research that's already done: no new searches, so no Olostep credits.
// Body: { count: 1 to 5, tones?: { x, linkedin } }. Each post passes the same quality check as a run's.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const stopBy = deadline();
  const { id } = await ctx.params;
  const body = await req.json().catch(() => ({}));
  const count = Number(body.count);
  if (!Number.isInteger(count) || count < 1 || count > MORE_POSTS_MAX) return NextResponse.json({ error: `Choose 1 to ${MORE_POSTS_MAX} posts.` }, { status: 400 });
  if (!provider()) return NextResponse.json({ error: "Add QWEN_API_KEY, DEEPSEEK_API_KEY or ANTHROPIC_API_KEY to .env.local" }, { status: 500 });
  const run = /^[a-z0-9-]+$/.test(id) ? await readRun(id) : null;
  if (!run) return NextResponse.json({ error: "Run not found" }, { status: 404 });
  if (run.status === "running") return NextResponse.json({ error: "Wait for the run to finish" }, { status: 409 });
  const stories = usableStories(run);
  if (!run.brief || !stories.length) return NextResponse.json({ error: "This research has no problems to write about." }, { status: 400 });

  const x = body.tones ? parseTone(body.tones.x) : null;
  const linkedin = body.tones ? parseTone(body.tones.linkedin) : null;
  if (body.tones && (!x || !linkedin)) return NextResponse.json({ error: "Choose a tone for each network." }, { status: 400 });
  const tones: Record<Net, ToneChoice> = x && linkedin ? { x, linkedin } : (run.input.tones ?? DEFAULT_TONES);

  const existing = run.posts ?? [];
  const slots = planSlots(stories, count, nextPostNumber(existing), existing);
  const openings = existing.map((p) => opening(p.x));
  const tokens = { input: 0, output: 0 };
  const results = await Promise.all(
    slots.map(async (slot) => {
      try {
        const c = await checkPost(run, { slot, tones, avoidOpenings: openings }, undefined, stopBy);
        tokens.input += c.usage.inputTokens;
        tokens.output += c.usage.outputTokens;
        return c.held ? null : c.post;
      } catch {
        return null;
      }
    }),
  );
  const fresh = results.filter((p): p is Post => !!p);
  if (!fresh.length) return NextResponse.json({ error: "Orbio couldn't write posts that met its quality bar this time. Try again or pick another tone." }, { status: 502 });

  const result = await changeRun<NextResponse>(id, (r) => {
    // Number them after whatever is there now, in case posts changed meanwhile.
    let n = nextPostNumber(r.posts);
    const added = fresh.map((p) => {
      const id = `P${n++}`;
      return { ...p, id, link: p.link.replace(/utm_campaign=[^&]*/, `utm_campaign=${id.toLowerCase()}`) };
    });
    r.posts = [...(r.posts ?? []), ...added];
    r.tokens = { input: r.tokens.input + tokens.input, output: r.tokens.output + tokens.output };
    if (r.status === "abstained") {
      r.status = "done";
      delete r.abstainReason;
    }
    return { action: "save", result: NextResponse.json({ posts: added }) };
  });
  return result ?? NextResponse.json({ error: "Run not found" }, { status: 404 });
}
