import { z } from "zod";
import { criticContext, reviewPost, shortenForX } from "./critic";
import { hostname, undash, X_LIMIT, xLength } from "./format";
import { structured } from "./llm";
import { quoteIsInSource } from "./quotes";
import { ANGLE_ORDER, ANGLES, PLATFORM_LABEL, toneGuide, type Angle, type Net, type Post, type PostReview, type Run, type Story, type ToneChoice } from "./types";

// The content engine. Research gives Orbio a few problems buyers keep raising; each post takes one
// problem and one angle on it (a pain point, a how-to, an insight and so on), so the stories are a
// starting point, not the output. Every post then passes an internal quality check, and a post that
// falls short is written again.

type Usage = { inputTokens: number; outputTokens: number };
const NETS: Net[] = ["x", "linkedin"];
const NET_NAME: Record<Net, string> = { x: "X", linkedin: "LinkedIn" };
const MAX_ATTEMPTS = 3;

// With a deadline, no rewrite starts in the last minute (one takes about 40 seconds with its check),
// and anything unfinished 20 seconds before the end is dropped, which leaves time to save the run.
const REWRITE_MS = 60_000;
const SAVE_MS = 20_000;
export const timeToWrite = (deadline?: number) => !deadline || Date.now() < deadline - REWRITE_MS;

function inTime<T>(deadline: number | undefined, work: Promise<T>): Promise<T> {
  if (!deadline) return work;
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("no time left")), Math.max(0, deadline - SAVE_MS - Date.now()));
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}

export type Slot = { id: string; storyId: string; angle: Angle };
export type WriteJob = { slot: Slot; tones: Record<Net, ToneChoice>; avoidOpenings?: string[]; feedback?: Feedback };
type Feedback = Partial<Record<Net, PostReview>> & { facts?: string };
export type Draft = { slot: Slot; post: Post; problems: string[] };
export type Checked = { post: Post; attempts: number; passed: boolean; held: boolean; score: number; usage: Usage };

const sum = (a: Usage, b: Usage): Usage => ({ inputTokens: a.inputTokens + b.inputTokens, outputTokens: a.outputTokens + b.outputTokens });
const ZERO: Usage = { inputTokens: 0, outputTokens: 0 };

export function utm(url: string, source: string, campaign: string) {
  try {
    const u = new URL(url);
    u.searchParams.set("utm_source", source);
    u.searchParams.set("utm_medium", "social");
    u.searchParams.set("utm_campaign", campaign);
    return u.toString();
  } catch {
    return url;
  }
}

// Stories whose key claim held up on the live web can carry posts.
export const usableStories = (run: Run) => (run.stories ?? []).filter((s) => s.checks[0]?.verdict !== "contradicted");

// Hand each post a story and an angle. Stories take turns, and a story gets a new angle each time
// it comes round, so posts don't repeat each other. `taken` lists pairs that already have a post.
export function planSlots(stories: Story[], count: number, firstId: number, taken: Pick<Post, "storyId" | "angle">[] = []): Slot[] {
  const used = new Set(taken.map((p) => `${p.storyId}:${p.angle ?? "story"}`));
  const slots: Slot[] = [];
  const add = (storyId: string, angle: Angle) => slots.push({ id: `P${firstId + slots.length}`, storyId, angle });
  for (let i = 0; slots.length < count && i < stories.length * ANGLE_ORDER.length; i++) {
    const s = stories[i % stories.length];
    const angle = ANGLE_ORDER[(Math.floor(i / stories.length) + (i % stories.length)) % ANGLE_ORDER.length];
    if (used.has(`${s.id}:${angle}`)) continue;
    used.add(`${s.id}:${angle}`);
    add(s.id, angle);
  }
  // More posts than pairs: pairs come round again, and the writer is told to avoid earlier openings.
  for (let j = 0; slots.length < count; j++) add(stories[j % stories.length].id, ANGLE_ORDER[j % ANGLE_ORDER.length]);
  return slots;
}

// The next free number for a new post: P1 for a new run, after the highest P for more posts.
export const nextPostNumber = (posts: Post[] = []) => posts.reduce((n, p) => Math.max(n, Number(/^P(\d+)$/.exec(p.id ?? "")?.[1] ?? 0)), 0) + 1;

export const opening = (text: string) => text.trim().split(/\n|(?<=[.!?])\s/)[0].slice(0, 90);

const PostSchema = z.object({
  x: z.string(),
  linkedin: z.string(),
  cardHeadline: z.string(),
  cardQuote: z.string(),
  cardQuoteEvidenceId: z.string(),
  factIdsUsed: z.array(z.string()),
  where: z.array(z.object({ place: z.string(), reason: z.string() })),
});

const WRITER_SYSTEM =
  "You write social posts for a product, grounded in real conversations where buyers describe a problem. " +
  "Each post takes the angle it is given. Write as the founder or the team, first person, plain and specific. " +
  "No hype words, no engagement bait, at most 2 hashtags. Write each network in the tone asked for it. " +
  "Only state product facts from the list, and list the ids you used. Never invent numbers, customers or results, and never present quotes from the public as customer testimonials. " +
  "X post: at most 250 characters, no link (a link is added after it). LinkedIn post: 80 to 180 words, short paragraphs, no link. " +
  "cardHeadline: 4 to 9 words for an image. cardQuote must be copied exactly from one of the verified quotes, with its id in cardQuoteEvidenceId. " +
  "In where, suggest 2 or 3 specific places to share the post (a subreddit, Hacker News, X, LinkedIn, Indie Hackers, a GitHub discussion or a forum) based on where these people talked, each with a one-line reason.";

function problemBlock(run: Run, storyId: string) {
  const story = run.stories!.find((s) => s.id === storyId)!;
  const cluster = run.clusters?.find((c) => c.id === story.clusterId);
  const ev = new Map((run.evidence ?? []).map((e) => [e.id, e]));
  const quotes = (cluster?.quotes ?? [])
    .filter((q) => q.verified && ev.has(q.evidenceId))
    .map((q) => `${q.evidenceId} (${PLATFORM_LABEL[ev.get(q.evidenceId)!.platform]}): "${q.quote}"`)
    .join("\n");
  return (
    `The problem: ${cluster?.pain ?? story.title} (raised by ${cluster?.people ?? 2} people)\n` +
    `Buyer story: ${story.persona}. ${story.situation} They tried: ${story.tried} What broke: ${story.broke} With the product: ${story.resolution}\n` +
    `Verified quotes:\n${quotes}`
  );
}

export async function writePost(run: Run, job: WriteJob): Promise<Draft & { usage: Usage }> {
  const b = run.brief!;
  const { slot, tones, feedback } = job;
  const fb = feedback
    ? "\n\nAn editor rejected the previous version of this post. Write a new version that fixes this:\n" +
      NETS.filter((n) => feedback[n])
        .map((n) => `${NET_NAME[n]}: ${feedback[n]!.summary}\n${feedback[n]!.notes.map((x) => `- ${x}`).join("\n")}`)
        .join("\n") +
      (feedback.facts ? `\nFacts: the previous version ${feedback.facts}. Use only fact ids from the list.` : "")
    : "";
  const { data, usage } = await structured({
    effort: "medium",
    schema: PostSchema,
    system: WRITER_SYSTEM,
    user:
      `Product: ${b.name}: ${b.oneLiner}\nFeature: ${b.featureSummary}\nBuyer: ${run.input.buyer}\n\nProduct facts:\n` +
      b.facts.map((f) => `${f.id}: ${f.claim}`).join("\n") +
      `\n\n${problemBlock(run, slot.storyId)}\n\n` +
      `Angle: ${ANGLES[slot.angle].label}. ${ANGLES[slot.angle].brief}\n` +
      `Tone for X: ${toneGuide(tones.x)}\nTone for LinkedIn: ${toneGuide(tones.linkedin)}\n` +
      (job.avoidOpenings?.length ? `\nOther posts in this set open like this. Open differently:\n${job.avoidOpenings.map((o) => `- ${o}`).join("\n")}\n` : "") +
      fb +
      "\n\nWrite this one post set.",
  });
  let total = usage;

  const factIds = new Set(b.facts.map((f) => f.id));
  const unknown = data.factIdsUsed.filter((id) => !factIds.has(id));
  const problems = unknown.length ? [`used facts that don't exist (${unknown.join(", ")})`] : [];

  // Too long for X is fixable: shorten it rather than failing the post.
  let x = undash(data.x);
  if (xLength(x) > X_LIMIT) {
    const r = await shortenForX(x);
    x = r.text;
    total = sum(total, r.usage);
  }

  // A card quote that isn't really in its source is swapped for one of the problem's verified quotes.
  const ev = new Map((run.evidence ?? []).map((e) => [e.id, e]));
  let e = ev.get(data.cardQuoteEvidenceId);
  let cardQuote = data.cardQuote;
  if (!e || !quoteIsInSource(cardQuote, e.text)) {
    const story = run.stories!.find((s) => s.id === slot.storyId)!;
    const q = run.clusters?.find((c) => c.id === story.clusterId)?.quotes.find((q) => q.verified);
    e = q ? ev.get(q.evidenceId) : undefined;
    cardQuote = q?.quote ?? "";
  }
  const cardQuoteSource = !e
    ? ""
    : e.platform === "web"
      ? `From ${hostname(e.url)}`
      : e.author
        ? `${e.author} on ${PLATFORM_LABEL[e.platform]}`
        : `Posted on ${PLATFORM_LABEL[e.platform]}`;

  const post: Post = {
    id: slot.id,
    storyId: slot.storyId,
    angle: slot.angle,
    x,
    linkedin: undash(data.linkedin),
    cardHeadline: undash(data.cardHeadline),
    cardQuote,
    cardQuoteSource,
    where: data.where,
    link: utm(run.input.productUrl, "orbio", slot.id.toLowerCase()),
  };
  return { slot, post, problems, usage: total };
}

async function grade(run: Run, post: Post, tones: Record<Net, ToneChoice>) {
  const context = criticContext(run, post);
  if (!context) throw new Error("No research to check this post against");
  const results = await Promise.all(NETS.map((net) => reviewPost(context, net, post[net], tones[net])));
  return {
    reviews: { x: results[0].review, linkedin: results[1].review } as Record<Net, PostReview>,
    usage: results.reduce((u, r) => sum(u, r.usage), ZERO),
  };
}

// Rank attempts: a pass beats a weak post, a weak post beats an off-topic one, then the higher score.
const rank = (c: Pick<Checked, "passed" | "held" | "score">) => (c.passed ? 2000 : c.held ? 0 : 1000) + c.score;

// Check one post. While it falls short, write it again with the editor's notes, up to 3 attempts.
// Returns the best attempt; the caller drops a post that is still off-topic or ungrounded.
// Near the deadline it stops early and returns the best attempt so far.
export async function checkPost(run: Run, job: WriteJob, first?: Draft, deadline?: number): Promise<Checked> {
  let usage = ZERO;
  let best: Omit<Checked, "usage"> | null = null;
  let feedback: Feedback | undefined;
  let tried = 0;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    if (best && !timeToWrite(deadline)) break;
    const attemptPost = async () => {
      let draft: Draft;
      if (attempt === 1 && first) draft = first;
      else {
        const w = await writePost(run, { ...job, feedback });
        usage = sum(usage, w.usage);
        draft = w;
      }
      const g = await grade(run, draft.post, job.tones);
      usage = sum(usage, g.usage);
      return { draft, g };
    };
    let result: Awaited<ReturnType<typeof attemptPost>>;
    try {
      result = await inTime(deadline, attemptPost());
    } catch (e) {
      // A rewrite that fails or runs out of time doesn't lose the attempt before it.
      if (best) break;
      throw e;
    }
    tried = attempt;
    const { draft, g } = result;
    const held = draft.problems.length > 0 || NETS.some((n) => g.reviews[n].verdict === "hold");
    const passed = !held && NETS.every((n) => g.reviews[n].verdict === "ready");
    const score = Math.min(...NETS.map((n) => g.reviews[n].score));
    const candidate = { post: { ...draft.post, review: g.reviews }, attempts: attempt, passed, held, score };
    if (!best || rank(candidate) > rank(best)) best = candidate;
    if (passed) break;
    feedback = { ...g.reviews, ...(draft.problems.length ? { facts: draft.problems.join("; ") } : {}) };
  }
  return { ...best!, attempts: tried, usage };
}
