import { z } from "zod";
import { X_LIMIT, xLength, undash } from "./format";
import { structured } from "./llm";
import { ANGLES, PLATFORM_LABEL, REVIEW_CHECKS, toneGuide, type Net, type Post, type PostReview, type ReviewCheck, type ReviewVerdict, type Run, type ToneChoice } from "./types";

// The quality check: an internal second pass that reads each post the way a strict editor would.
// Users never see it. A post that doesn't pass is written again (see content.ts).
// The model grades; code turns the grades into a verdict, so the rules stay fixed.

type Usage = { inputTokens: number; outputTokens: number };
const CHECKS = Object.keys(REVIEW_CHECKS) as ReviewCheck[];
const NET_NAME: Record<Net, string> = { x: "X", linkedin: "LinkedIn" };

// Everything the critic needs to judge one post: what the product really does, what people really said,
// and the angle the post was asked to take.
export function criticContext(run: Run, post: Pick<Post, "storyId" | "angle">) {
  const b = run.brief;
  const story = run.stories?.find((s) => s.id === post.storyId);
  if (!b || !story) return null;
  const cluster = run.clusters?.find((c) => c.id === story.clusterId);
  const ev = new Map((run.evidence ?? []).map((e) => [e.id, e]));
  const quotes = (cluster?.quotes ?? [])
    .filter((q) => q.verified && ev.has(q.evidenceId))
    .map((q) => `- (${PLATFORM_LABEL[ev.get(q.evidenceId)!.platform]}) "${q.quote}"`)
    .join("\n");
  return (
    `Product: ${b.name}: ${b.oneLiner}\nFeature: ${b.featureSummary}\nBuyer: ${run.input.buyer}\n\n` +
    `Checked product facts (the only things a post may claim about the product):\n${b.facts.map((f) => `- ${f.claim}`).join("\n")}\n\n` +
    `The problem: ${cluster?.pain ?? story.title}\n` +
    `Story: ${story.persona}. ${story.situation} They tried: ${story.tried} What broke: ${story.broke} The fix: ${story.resolution}\n\n` +
    `What people wrote (verified, word for word):\n${quotes || "- none"}` +
    (post.angle ? `\n\nThe post's angle: ${ANGLES[post.angle].label}: ${ANGLES[post.angle].brief}` : "")
  );
}

// Notes come first, so the model looks for problems before it grades.
const ReviewSchema = z.object({
  notes: z.array(z.string()),
  relevance: z.number().int(),
  grounding: z.number().int(),
  specificity: z.number().int(),
  voice: z.number().int(),
  fit: z.number().int(),
  summary: z.string(),
});

const CRITIC_SYSTEM =
  "You are Orbio's critic: a strict senior editor reviewing a founder's social post before it goes out. You did not write it. " +
  "Your job is to stop posts that are irrelevant, made up, generic or embarrassing, and to give the writer specific fixes.\n\n" +
  "Grade five checks from 1 to 5:\n" +
  "- relevance: 5 means the post is clearly about the problem the quoted people raised and shows how this feature answers it. 1 means off-topic, about something else, or the feature doesn't connect to the problem.\n" +
  "- grounding: 5 means every claim about the product matches a checked fact and nothing is invented: no made-up numbers, customers, results or features. Quotes from the public are never presented as customer testimonials. 1 means it claims something the facts don't support or misrepresents the people quoted.\n" +
  "- specificity: 5 means concrete details from the story: the situation, what broke, the actual fix. 1 means generic marketing that could be about any product.\n" +
  "- voice: 5 means it matches the requested tone for this network and sounds like a real person, in plain words. 1 means hype words (revolutionary, game-changer, unlock, supercharge, seamless, effortless), clichés, engagement bait (Agree? Thoughts?), emoji walls, more than 2 hashtags, an obviously machine-written rhythm, or a tone far from the one requested. A fun tone may use up to 2 emoji.\n" +
  "- fit: for X, one clear idea, a strong first line, within the length limit. For LinkedIn, a first line that earns the click, short paragraphs, 80 to 180 words, a clear takeaway. 1 means the wrong shape for the network.\n\n" +
  "Be honest and strict. A typical first draft scores 3 or 4 on most checks. Give a 5 only when you cannot name any way to improve that check. " +
  "Phrases any vendor could write (AI-powered, no code needed, game-changing, all-in-one) count against specificity and voice.\n\n" +
  "Write notes first: up to 4 concrete fixes, each quoting the exact phrase to change and saying what to write instead. Every check below 5 needs a note that would raise it. " +
  "Leave notes empty only if every check is a 5. " +
  "summary: one plain sentence on the main thing to fix, or on why it is ready. Write without em dashes.";

const clamp = (n: number) => Math.min(5, Math.max(1, Math.round(n)));
// Orbio's house style has no em or en dashes: a comma reads the same.
const plain = undash;

// Fixed rules: anything irrelevant or made up is held back; anything weak goes back for a rewrite.
export function verdictOf(checks: Record<ReviewCheck, number>): ReviewVerdict {
  if (checks.relevance <= 2 || checks.grounding <= 2) return "hold";
  if (CHECKS.some((c) => checks[c] <= 3)) return "revise";
  return "ready";
}

export async function reviewPost(context: string, net: Net, text: string, tone?: ToneChoice): Promise<{ review: PostReview; usage: Usage }> {
  const length = net === "x" ? `${xLength(text)} of ${X_LIMIT} characters, counting the link that is added after it` : `${text.trim().split(/\s+/).length} words`;
  const { data, usage } = await structured({
    effort: "medium",
    schema: ReviewSchema,
    system: CRITIC_SYSTEM,
    user:
      `${context}\n\nNetwork: ${NET_NAME[net]}\nLength: ${length}\n` +
      (tone ? `Requested tone: ${toneGuide(tone)}\n` : "") +
      `\n<post>\n${text}\n</post>\n\nGrade this post.`,
  });
  const checks = Object.fromEntries(CHECKS.map((c) => [c, clamp(data[c])])) as Record<ReviewCheck, number>;
  // Code knows the X limit exactly: a post that doesn't fit can't pass on fit.
  if (net === "x" && xLength(text) > X_LIMIT) checks.fit = Math.min(checks.fit, 2);
  const total = CHECKS.reduce((n, c) => n + checks[c], 0);
  return {
    review: {
      verdict: verdictOf(checks),
      score: Math.round((total / (CHECKS.length * 5)) * 100),
      checks,
      summary: plain(data.summary),
      notes: data.notes.map(plain).filter(Boolean).slice(0, 4),
      reviewedText: text,
      at: Date.now(),
    },
    usage,
  };
}

// ---------- fitting X's limit ----------

// Cut at the last full sentence that fits, or at a word, as a last resort.
export function trimToFit(text: string) {
  const budget = X_LIMIT - 25;
  if (xLength(text) <= X_LIMIT) return text;
  const chars = [...text].slice(0, budget).join("");
  const end = Math.max(chars.lastIndexOf(". "), chars.lastIndexOf("! "), chars.lastIndexOf("? "));
  if (end > budget * 0.5) return chars.slice(0, end + 1).trim();
  return chars.slice(0, chars.lastIndexOf(" ")).trim().replace(/[,;:]$/, "") + "…";
}

const ShortSchema = z.object({ x: z.string() });

export async function shortenForX(text: string): Promise<{ text: string; usage: Usage }> {
  try {
    const { data, usage } = await structured({
      effort: "low",
      schema: ShortSchema,
      system: "You shorten an X post without changing its meaning or adding anything. Keep the founder's voice and the facts. No link.",
      user: `Shorten this to at most 230 characters:\n\n${text}`,
    });
    return { text: trimToFit(undash(data.x)), usage };
  } catch {
    return { text: trimToFit(text), usage: { inputTokens: 0, outputTokens: 0 } };
  }
}
