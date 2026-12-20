import { provider } from "@/lib/llm";
import { after, connection, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { randomUUID } from "node:crypto";
import { newRun, runPipeline } from "@/lib/pipeline";
import { visibleRuns } from "@/lib/access";
import { getSession } from "@/lib/auth";
import { createRun } from "@/lib/store";
import { hostname } from "@/lib/format";
import { claimRun, DEVICE_COOKIE, releaseRun, rememberDevice } from "@/lib/trials";
import { classifyLink } from "@/lib/links";
import { deadline, DEFAULT_DEPTH, DEPTHS_HERE } from "@/lib/limits";
import { ALL_SOURCES, DEPTHS, MAX_LINKS, POST_COUNT, parseTone, type Depth, type Net, type Platform, type ToneChoice } from "@/lib/types";

// Vercel Hobby refuses to deploy anything above 300. On Pro this can go up to 800.
export const maxDuration = 300;

export async function GET() {
  await connection();
  const runs = (await visibleRuns()).map((r) => ({
    id: r.id,
    createdAt: r.createdAt,
    status: r.status,
    name: r.brief?.name ?? hostname(r.input.productUrl),
    feature: r.input.feature,
    stories: r.stories?.length ?? 0,
  }));
  return NextResponse.json({ runs });
}

export async function POST(req: Request) {
  const stopBy = deadline();
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Log in to continue." }, { status: 401 });
  const body = await req.json().catch(() => ({}));
  const productUrl = String(body.productUrl ?? "").trim();
  const docsUrl = String(body.docsUrl ?? "").trim();
  const feature = String(body.feature ?? "").trim();
  const buyer = String(body.buyer ?? "").trim();
  const depth: Depth = ["quick", "standard", "deep"].includes(body.depth) ? body.depth : DEFAULT_DEPTH;
  const isUrl = (u: string) => /^https?:\/\/\S+\.\S+/.test(u);
  if (!isUrl(productUrl)) return NextResponse.json({ error: "Enter the product's web address, starting with https://" }, { status: 400 });
  if (docsUrl && !isUrl(docsUrl)) return NextResponse.json({ error: "The docs link must start with https://" }, { status: 400 });
  if (feature.length < 3) return NextResponse.json({ error: "Say which feature to promote." }, { status: 400 });
  if (buyer.length < 3) return NextResponse.json({ error: "Say who the buyer is." }, { status: 400 });
  if (!DEPTHS_HERE.includes(depth)) return NextResponse.json({ error: `${DEPTHS[depth].label} runs are off for now. Pick Quick instead.` }, { status: 400 });
  // Where to look. Leaving it out means every source.
  let sources: Platform[] | undefined;
  if (body.sources !== undefined) {
    if (!Array.isArray(body.sources) || body.sources.some((s: unknown) => !ALL_SOURCES.includes(s as Platform))) {
      return NextResponse.json({ error: "Unknown source" }, { status: 400 });
    }
    sources = ALL_SOURCES.filter((s) => body.sources.includes(s));
    if (sources.length < 2) return NextResponse.json({ error: "Pick at least 2 places to look." }, { status: 400 });
    if (sources.length === ALL_SOURCES.length) sources = undefined;
  }
  // The user's own pages and sites.
  const rawLinks: unknown[] = Array.isArray(body.links) ? body.links : [];
  const links = [...new Set(rawLinks.map((l) => (typeof l === "string" ? classifyLink(l)?.url : undefined)))].filter((l): l is string => !!l);
  if (rawLinks.length && links.length !== rawLinks.length) return NextResponse.json({ error: "Each of your sources must be a full web address, starting with https://" }, { status: 400 });
  if (links.length > MAX_LINKS) return NextResponse.json({ error: `Add at most ${MAX_LINKS} of your own sources.` }, { status: 400 });
  let postCounts: Record<Net, number> | undefined;
  if (body.postCounts !== undefined) {
    const x = Number(body.postCounts?.x);
    const linkedin = Number(body.postCounts?.linkedin);
    const ok = (n: number) => Number.isInteger(n) && n >= 0 && n <= POST_COUNT.max;
    if (!ok(x) || !ok(linkedin) || x + linkedin === 0) {
      return NextResponse.json({ error: `Choose 0 to ${POST_COUNT.max} posts for each network, and at least 1 in all.` }, { status: 400 });
    }
    postCounts = { x, linkedin };
  }
  const count = postCounts ? Math.max(postCounts.x, postCounts.linkedin) : Number(body.postCount ?? POST_COUNT.default);
  if (!Number.isInteger(count) || count < POST_COUNT.min || count > POST_COUNT.max) {
    return NextResponse.json({ error: `Choose between ${POST_COUNT.min} and ${POST_COUNT.max} posts.` }, { status: 400 });
  }
  let tones: Record<Net, ToneChoice> | undefined;
  if (body.tones !== undefined) {
    const x = parseTone(body.tones?.x);
    const linkedin = parseTone(body.tones?.linkedin);
    if (!x || !linkedin) return NextResponse.json({ error: "Choose a tone for each network, and describe a custom tone in a few words." }, { status: 400 });
    tones = { x, linkedin };
  }
  if (!provider()) return NextResponse.json({ error: "Add DEEPSEEK_API_KEY or ANTHROPIC_API_KEY to .env.local" }, { status: 500 });

  const id = randomUUID().slice(0, 8);
  const run = newRun(id, {
    productUrl,
    docsUrl: docsUrl || undefined,
    feature,
    buyer,
    depth,
    postCount: count,
    ...(postCounts && postCounts.x !== postCounts.linkedin ? { postCounts } : {}),
    ...(sources ? { sources } : {}),
    ...(links.length ? { links } : {}),
    ...(tones ? { tones } : {}),
  });
  run.model = `${provider()!.name} (${provider()!.model})`;
  if (stopBy) run.deadline = stopBy;
  if (!session.open) run.owner = session.uid;
  // Only now, with a valid request, does the device spend one of its free runs.
  const claim = await claimRun((await cookies()).get(DEVICE_COOKIE)?.value, session);
  if (!claim.ok) {
    const res = NextResponse.json({ error: claim.error, limit: true }, { status: 429 });
    rememberDevice(res, claim);
    return res;
  }
  try {
    await createRun(run);
  } catch (e) {
    await releaseRun(claim);
    throw e;
  }
  after(() => runPipeline(run).catch((e) => console.error(`Run ${run.id} ended with an error:`, e)));
  const res = NextResponse.json({ id });
  rememberDevice(res, claim);
  return res;
}
