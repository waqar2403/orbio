import { hostname, X_LIMIT, xLength } from "./format";
import { z } from "zod";
import { provider, structured } from "./llm";

const writer = () => provider()?.name ?? "The model";
import * as olostep from "./olostep";
import { parseXSearch } from "./xposts";
import { saveRun } from "./store";
import {
  DEPTHS,
  PLATFORM_LABEL,
  STEPS,
  type OlostepEndpoint,
  type PlannedQuery,
  type ClaimCheck,
  type Cluster,
  type Evidence,
  type Fact,
  type Platform,
  type Post,
  type Run,
  type RunInput,
  type StepId,
  type Story,
} from "./types";

const DOMAINS: Record<Exclude<Platform, "x">, string[]> = {
  reddit: ["reddit.com"],
  hn: ["news.ycombinator.com"],
  indiehackers: ["indiehackers.com"],
  producthunt: ["producthunt.com"],
  stackoverflow: ["stackoverflow.com"],
};

// ---------- quote checking: a quote counts only if it is really in the source ----------

function norm(s: string) {
  return s
    .toLowerCase()
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/[*_`#>\[\]()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function quoteIsInSource(quote: string, source: string): boolean {
  const src = norm(source);
  const parts = quote
    .split(/\.\.\.|…/)
    .map((p) => norm(p).replace(/^["']|["']$/g, "").trim())
    .filter((p) => p.length > 0);
  if (!parts.length) return false;
  if (parts.join(" ").length < 15) return false;
  return parts.every((p) => src.includes(p));
}

// ---------- run bookkeeping ----------

export function newRun(id: string, input: RunInput): Run {
  const steps = Object.fromEntries(STEPS.map((s) => [s.id, { status: "waiting" }])) as Run["steps"];
  return {
    id,
    createdAt: Date.now(),
    input,
    status: "running",
    steps,
    log: [],
    credits: 0,
    tokens: { input: 0, output: 0 },
  };
}

class Tracker {
  private pendingWrite = Promise.resolve();

  constructor(public run: Run) {}
  save() {
    const write = this.pendingWrite.then(() => saveRun(this.run));
    this.pendingWrite = write.catch(() => {});
    return write;
  }
  log(text: string) {
    this.run.log.push({ at: Date.now(), text });
    return this.save();
  }
  start(id: StepId, detail?: string) {
    this.run.steps[id] = { status: "running", detail, startedAt: Date.now() };
    return this.save();
  }
  done(id: StepId, detail?: string) {
    this.run.steps[id] = { ...this.run.steps[id], status: "done", detail, endedAt: Date.now() };
    return this.save();
  }
  skip(id: StepId, detail?: string) {
    this.run.steps[id] = { status: "skipped", detail };
  }
  credits(n: number, endpoint?: OlostepEndpoint) {
    this.run.credits += n;
    if (endpoint) {
      this.run.olostep ??= { maps: 0, scrapes: 0, searches: 0, answers: 0 };
      this.run.olostep[endpoint]++;
    }
  }
  tokens(u: { inputTokens: number; outputTokens: number }) {
    this.run.tokens.input += u.inputTokens;
    this.run.tokens.output += u.outputTokens;
  }
}

async function pool<T, R>(items: T[], size: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

// ---------- step 1: read the product ----------

const BriefSchema = z.object({
  name: z.string(),
  oneLiner: z.string(),
  featureSummary: z.string(),
  problemsSolved: z.array(z.string()),
  alternatives: z.array(z.string()),
  facts: z.array(
    z.object({
      claim: z.string(),
      quote: z.string(),
      sourceUrl: z.string(),
    }),
  ),
});

const depthOf = (t: Tracker) => DEPTHS[t.run.input.depth ?? "standard"];

// Pages that never describe the product: translations, blogs, legal, hiring.
const LOCALE = /^\/[a-z]{2}(-[a-z]{2})?(\/|$)/i;
const NOISE = /\/(blog|news|posts?|articles?|careers|jobs|legal|privacy|terms|cookies?|press|answers|tag|category|author|changelog|glossary|learn|resources|guides?|tutorials?|templates?|webinars?|events?|customers?|case-studies)(\/|$)/i;

function cleanUrl(u: string) {
  return u.split("#")[0].split("?")[0].replace(/\/$/, "");
}

// Olostep Maps ranks the site's pages against the feature; we keep the product pages.
async function pickPages(t: Tracker): Promise<string[]> {
  const { productUrl, docsUrl, feature } = t.run.input;
  const want = depthOf(t).pages;
  const fixed = [productUrl, ...(docsUrl ? [docsUrl] : [])].map(cleanUrl);
  const host = new URL(productUrl).hostname.replace(/^www\./, "");
  try {
    const m = await olostep.map(productUrl, { query: `${feature} pricing docs features`, topN: 30 });
    t.credits(m.credits, "maps");
    const picked = m.urls
      .map(cleanUrl)
      .filter((u) => {
        try {
          const x = new URL(u);
          const h = x.hostname.replace(/^www\./, "");
          return (h === host || h.endsWith(`.${host}`)) && !LOCALE.test(x.pathname) && !NOISE.test(x.pathname);
        } catch {
          return false;
        }
      });
    // Prefer pages whose path names the feature, then pricing and docs, keeping Maps' order otherwise.
    const words = feature.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3);
    const score = (u: string) => {
      const path = new URL(u).pathname.toLowerCase();
      return words.filter((w) => path.includes(w)).length * 2 + (/pricing|docs|features?|api/.test(path) ? 1 : 0);
    };
    const ranked = picked.map((u, i) => ({ u, s: score(u), i })).sort((a, b) => b.s - a.s || a.i - b.i).map((x) => x.u);
    const urls = [...new Set([...fixed, ...ranked])].slice(0, Math.max(want, fixed.length));
    await t.log(`Olostep Maps ranked ${m.urls.length} pages on ${host}; reading ${urls.length}`);
    return urls;
  } catch (e) {
    await t.log(`Olostep Maps failed, reading the given pages only: ${(e as Error).message}`);
    return fixed;
  }
}

async function readProduct(t: Tracker) {
  const { feature, buyer } = t.run.input;
  await t.start("read", "Finding the right product pages with Olostep Maps");
  const urls = await pickPages(t);
  const pages = await pool(urls, 4, async (u) => {
    try {
      const p = await olostep.scrape(u, { maxChars: 25_000 });
      t.credits(p.credits, "scrapes");
      await t.log(`Scraped ${u} (${p.markdown.length.toLocaleString()} characters)`);
      return p;
    } catch (e) {
      await t.log(`Couldn't scrape ${u}: ${(e as Error).message}`);
      return null;
    }
  });
  const ok = pages.filter((p): p is olostep.ScrapeResult => !!p && p.markdown.length > 200);
  if (!ok.length) throw new Error("Olostep couldn't read the product page. Check the URL.");

  const { data, usage } = await structured({
    effort: "medium",
    schema: BriefSchema,
    system:
      "You read a startup's own web pages and pull out what is true about one feature. " +
      "Every fact must be backed by a quote copied exactly, character for character, from the page text you were given. " +
      "Never add facts that are not on the pages. Prefer concrete facts: what it does, inputs and outputs, limits, prices, integrations.",
    user:
      `Feature to promote: ${feature}\nBuyer: ${buyer}\n\n` +
      ok.map((p) => `<page url="${p.url}">\n${p.markdown}\n</page>`).join("\n\n") +
      "\n\nReturn the product name, a one-line description, a short summary of the feature, " +
      "the problems the feature solves (in the buyer's words, not marketing words), " +
      "alternatives: up to 6 tools or manual workarounds a buyer would use today instead (named on the pages or widely known in this category), " +
      "and 6 to 12 facts about the feature, each with an exact quote and the page URL it came from.",
  });
  t.tokens(usage);

  const facts: Fact[] = [];
  for (const f of data.facts) {
    const page = ok.find((p) => p.url === f.sourceUrl) ?? ok.find((p) => quoteIsInSource(f.quote, p.markdown));
    if (page && quoteIsInSource(f.quote, page.markdown)) {
      facts.push({ id: `F${facts.length + 1}`, claim: f.claim, quote: f.quote, sourceUrl: page.url });
    }
  }
  await t.log(`Kept ${facts.length} of ${data.facts.length} facts whose quotes were found on the page`);
  if (facts.length < 2) throw new Error("Couldn't find enough checkable facts on the product pages.");
  t.run.brief = { ...data, alternatives: data.alternatives.slice(0, 6), facts };
  await t.done("read", `${data.name}: ${facts.length} checked facts from ${ok.length} pages`);
}

// ---------- step 2: plan searches ----------

const PLATFORMS = ["x", "reddit", "hn", "indiehackers", "producthunt", "stackoverflow"] as const;

const PlanSchema = z.object({
  queries: z.array(
    z.object({
      platform: z.enum(PLATFORMS),
      angle: z.enum(["pain", "workaround", "alternative", "howto"]),
      query: z.string(),
      why: z.string(),
    }),
  ),
});

const QUERY_RULES =
  "How to write each search:\n" +
  "- Write it the way the buyer types it when they are stuck, before they know the product exists. Never use the product's name or its marketing words.\n" +
  "- Cover four angles: pain (the frustration itself), workaround (the manual hack they use now), alternative (complaints about or alternatives to a tool they use today), howto (asking how to do the job).\n" +
  "- x: 2 to 5 words, the buyer's own phrasing. Use one quoted phrase, or two phrases joined with OR. End with lang:en -filter:links.\n" +
  "- reddit: a post title a frustrated user would write, 5 to 12 words. Questions and complaints work best.\n" +
  "- hn: 'Ask HN' style or a technical discussion topic, 4 to 10 words.\n" +
  "- stackoverflow: a how-to or error question, 5 to 12 words, naming the stack if the buyer is a developer.\n" +
  "- indiehackers and producthunt: a founder asking for tools or alternatives, 4 to 10 words.\n" +
  "- No two searches may say the same thing in different words. Skip a platform if this buyer is not there.";

function normQ(q: string) {
  return q.toLowerCase().replace(/lang:en|-filter:\w+|["()]/g, " ").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

// Code, not the model, enforces the plan: no product name, no near-duplicates, sane length, a fair split.
function tidyPlan(t: Tracker, raw: z.infer<typeof PlanSchema>["queries"], limit: number, round: number) {
  const name = t.run.brief!.name.toLowerCase();
  const nameWords = name.split(/\s+/).filter((w) => w.length > 3);
  const existing = (t.run.queries ?? []).map((q) => new Set(normQ(q.query).split(" ")));
  const kept: typeof raw = [];
  const sets: Set<string>[] = [...existing];
  const perPlatform: Record<string, number> = {};
  const cap = Math.max(2, Math.ceil(limit / 3));
  for (const q of raw) {
    const n = normQ(q.query);
    const words = n.split(" ").filter(Boolean);
    if (words.length < 2 || words.length > 14) continue;
    if (n.includes(name) || (nameWords.length && nameWords.every((w) => n.includes(w)))) continue;
    const set = new Set(words);
    const dup = sets.some((s) => {
      const inter = [...set].filter((w) => s.has(w)).length;
      return inter / Math.min(set.size, s.size) > 0.75;
    });
    if (dup || (perPlatform[q.platform] ?? 0) >= cap) continue;
    let query = q.query.trim();
    if (q.platform === "x" && !/lang:/.test(query)) query += " lang:en";
    kept.push({ ...q, query });
    sets.push(set);
    perPlatform[q.platform] = (perPlatform[q.platform] ?? 0) + 1;
    if (kept.length >= limit) break;
  }
  return kept.map((q) => ({ platform: q.platform, query: q.query, why: q.why, angle: q.angle, round }));
}

async function planSearches(t: Tracker) {
  const d = depthOf(t);
  await t.start("plan", `${writer()} is planning where buyers talk about this problem`);
  const b = t.run.brief!;
  const { data, usage } = await structured({
    effort: "medium",
    schema: PlanSchema,
    system: "You plan searches that find real people describing a problem in their own words. " + QUERY_RULES,
    user:
      `Product (never search for it): ${b.name}: ${b.oneLiner}\nFeature: ${b.featureSummary}\nBuyer: ${t.run.input.buyer}\n` +
      `Problems it solves:\n- ${b.problemsSolved.join("\n- ")}\n` +
      (b.alternatives?.length ? `What buyers use today: ${b.alternatives.join(", ")}\n` : "") +
      `\nWrite ${d.queries + 4} searches. Give X and Reddit at least ${Math.max(2, Math.floor(d.queries / 4))} each, and use every angle at least once.`,
  });
  t.tokens(usage);
  t.run.queries = tidyPlan(t, data.queries, d.queries, 1);
  const angles = [...new Set(t.run.queries.map((q) => q.angle))].join(", ");
  await t.log(`Kept ${t.run.queries.length} of ${data.queries.length} searches after removing duplicates and product-name searches`);
  await t.done("plan", `${t.run.queries.length} searches across ${angles}`);
}

// ---------- step 3: discover ----------

// Olostep returns markdown; links and images get in the way of exact quotes.
function cleanThread(md: string) {
  return md
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 2 && !/^(login|submit|reply|flag|hide|past|favorite|share|report|save|vote)$/i.test(l))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n");
}

// Sites Olostep can open in full on this account. Reddit needs approval, so it stays as search snippets.
const READABLE: Platform[] = ["hn", "stackoverflow", "indiehackers", "producthunt"];

async function runQueries(t: Tracker, queries: PlannedQuery[], add: (e: Omit<Evidence, "id">) => void, save: () => Promise<void>) {
  const d = depthOf(t);
  await pool(queries, 4, async (q) => {
    try {
      if (q.platform === "x") {
        const searchX = async (query: string) => {
          const p = await olostep.scrape(`https://x.com/search?q=${encodeURIComponent(query)}&f=live`, { waitMs: 3000, maxChars: 60_000 });
          t.credits(p.credits, "scrapes");
          return parseXSearch(p.markdown);
        };
        let posts = await searchX(q.query);
        // Exact phrases often find nothing on X: retry once with the quotes removed.
        if (posts.length < 3 && q.query.includes('"')) {
          const loose = q.query.replace(/"/g, "");
          const more = await searchX(loose);
          await t.log(`X "${q.query}": ${posts.length} posts, retried without quotes: ${more.length}`);
          if (more.length > posts.length) posts = more;
        }
        posts.slice(0, d.xPosts).forEach((x) =>
          add({
            platform: "x",
            url: x.url,
            title: `@${x.handle}`,
            author: `@${x.handle}`,
            date: x.date,
            engagement: `${x.likes} likes, ${x.reposts} reposts, ${x.replies} replies`,
            text: x.text.slice(0, 2500),
            query: q.query,
          }),
        );
        await t.log(`X "${q.query}": ${posts.length} posts`);
      } else {
        const r = await olostep.search(q.query, { includeDomains: DOMAINS[q.platform], limit: d.perSearch });
        t.credits(r.credits, "searches");
        r.links.forEach((l) =>
          add({
            platform: q.platform,
            url: l.url,
            title: l.title,
            text: `${l.title}\n${l.description}`.slice(0, 5000),
            query: q.query,
          }),
        );
        await t.log(`${PLATFORM_LABEL[q.platform]} "${q.query}": ${r.links.length} results`);
      }
    } catch (e) {
      await t.log(`${PLATFORM_LABEL[q.platform]} "${q.query}" failed: ${(e as Error).message}`);
    }
    await save();
  });
}

const FollowSchema = z.object({ queries: PlanSchema.shape.queries });

async function discover(t: Tracker) {
  const d = depthOf(t);
  await t.start("discover", `Running ${t.run.queries!.length} Olostep searches`);
  const found: Evidence[] = [];
  const seen = new Set<string>();
  const add = (e: Omit<Evidence, "id">) => {
    const key = cleanUrl(e.url).toLowerCase();
    if (seen.has(key) || e.text.trim().length < (READABLE.includes(e.platform) ? 15 : 60)) return;
    seen.add(key);
    found.push({ ...e, id: `E${found.length + 1}` });
  };
  const save = () => {
    t.run.evidence = [...found];
    return t.save();
  };

  await runQueries(t, t.run.queries!, add, save);

  // Deep runs: a second round written from the exact words people used in round one.
  if (d.followUp && found.length) {
    await t.log(`${writer()} is writing follow-up searches from the words people used`);
    const b = t.run.brief!;
    const sample = found
      .slice(0, 40)
      .map((e) => `- [${PLATFORM_LABEL[e.platform]}] ${e.text.replace(/\s+/g, " ").slice(0, 220)}`)
      .join("\n");
    try {
      const { data, usage } = await structured({
        effort: "low",
        schema: FollowSchema,
        system: "You refine searches using the phrases real buyers used. " + QUERY_RULES,
        user:
          `Product (never search for it): ${b.name}. Buyer: ${t.run.input.buyer}\nFeature: ${b.featureSummary}\n\n` +
          `Searches already run:\n${t.run.queries!.map((q) => `- ${q.platform}: ${q.query}`).join("\n")}\n\n` +
          `What people wrote:\n${sample}\n\n` +
          `Write ${d.followUp + 3} new searches that reuse the strongest phrases people used about the problem. Do not repeat a search already run.`,
      });
      t.tokens(usage);
      const extra = tidyPlan(t, data.queries, d.followUp, 2);
      t.run.queries = [...t.run.queries!, ...extra];
      await t.log(`Round two: ${extra.length} searches`);
      await runQueries(t, extra, add, save);
    } catch (e) {
      await t.log(`Round two skipped: ${(e as Error).message}`);
    }
  }

  // Read the most promising threads in full, so quotes come from real comments, not search snippets.
  if (d.threads) {
    // Take threads round-robin across sites so one site doesn't use up the budget.
    const queues = READABLE.map((p) => found.filter((e) => e.platform === p));
    const picks: Evidence[] = [];
    while (picks.length < d.threads && queues.some((q) => q.length)) for (const q of queues) if (q.length && picks.length < d.threads) picks.push(q.shift()!);
    if (picks.length) await t.log(`Reading ${picks.length} threads in full with Olostep`);
    let read = 0;
    await pool(picks, 4, async (e) => {
      try {
        const p = await olostep.scrape(e.url, { maxChars: 40_000 });
        t.credits(p.credits, "scrapes");
        const text = cleanThread(p.markdown).slice(0, 9000);
        if (text.length > e.text.length) {
          e.text = `${e.title}\n${text}`;
          read++;
        }
      } catch (err) {
        await t.log(`Couldn't read ${hostname(e.url)}: ${(err as Error).message}`);
      }
    });
    await t.log(`Read ${read} of ${picks.length} threads in full`);
  }

  const kept = found.filter((e) => e.text.trim().length >= 60);
  kept.forEach((e, i) => (e.id = `E${i + 1}`));
  found.length = 0;
  found.push(...kept);
  t.run.evidence = found;
  const by = (p: Platform) => found.filter((e) => e.platform === p).length;
  const summary = (Object.keys(PLATFORM_LABEL) as Platform[])
    .filter((p) => by(p))
    .map((p) => `${by(p)} ${PLATFORM_LABEL[p]}`)
    .join(", ");
  if (found.length < 3) throw new Error("Olostep found too few conversations to work with.");
  await t.done("discover", `${found.length} conversations: ${summary}`);
}

// ---------- step 4: judge ----------

const JudgeSchema = z.object({
  clusters: z.array(
    z.object({
      pain: z.string(),
      whoFeelsIt: z.string(),
      fit: z.number().int().min(0).max(3),
      fitReason: z.string(),
      quotes: z.array(z.object({ evidenceId: z.string(), quote: z.string() })),
    }),
  ),
});

async function judge(t: Tracker) {
  await t.start("judge", `${writer()} is grouping complaints; code checks every quote`);
  const b = t.run.brief!;
  const ev = t.run.evidence!;
  const { data, usage } = await structured({
    effort: "high",
    maxTokens: 32000,
    schema: JudgeSchema,
    system:
      "You find problems that real people describe, and group the people who describe the same problem. " +
      "Use only the conversations given. A quote must be copied exactly from the conversation text, " +
      "15 to 300 characters, the words of the person with the problem. " +
      "Ignore promotion, vendor posts, news, and posts that only mention the topic. " +
      "Be strict: a weak or off-topic match is worse than none.",
    user:
      `Product: ${b.name}. Feature: ${b.featureSummary}\nBuyer: ${t.run.input.buyer}\n` +
      `Problems the feature solves:\n- ${b.problemsSolved.join("\n- ")}\n\n` +
      ev
        .map(
          (e) =>
            `<conversation id="${e.id}" platform="${PLATFORM_LABEL[e.platform]}" url="${e.url}"${e.author ? ` author="${e.author}"` : ""}>\n${e.text}\n</conversation>`,
        )
        .join("\n\n") +
      "\n\nGroup the conversations into 2 to 6 problems. For each: the pain in one plain sentence, who feels it, " +
      "fit from 0 to 3 (3: the feature directly solves it, 0: unrelated) with a one-line reason, " +
      "and the supporting quotes with their conversation ids. Leave out conversations that support nothing.",
  });
  t.tokens(usage);

  const byId = new Map(ev.map((e) => [e.id, e]));
  let checked = 0;
  let rejected = 0;
  const clusters: Cluster[] = data.clusters.map((c, i) => {
    const quotes = c.quotes
      .filter((q) => byId.has(q.evidenceId))
      .map((q) => {
        checked++;
        const ok = quoteIsInSource(q.quote, byId.get(q.evidenceId)!.text);
        if (!ok) rejected++;
        return { ...q, verified: ok };
      });
    const verified = quotes.filter((q) => q.verified);
    const sources = new Set(verified.map((q) => byId.get(q.evidenceId)!.author ?? byId.get(q.evidenceId)!.url));
    const platforms = [...new Set(verified.map((q) => byId.get(q.evidenceId)!.platform))];
    const people = sources.size;
    return {
      id: `C${i + 1}`,
      pain: c.pain,
      whoFeelsIt: c.whoFeelsIt,
      fit: c.fit,
      fitReason: c.fitReason,
      quotes,
      people,
      platforms,
      score: people * c.fit + platforms.length,
      qualifies: people >= 2 && c.fit >= 2,
    };
  });
  clusters.sort((a, b) => b.score - a.score);
  t.run.clusters = clusters;
  await t.log(`Checked ${checked} quotes against their sources: ${checked - rejected} found, ${rejected} rejected`);

  const good = clusters.filter((c) => c.qualifies);
  if (!good.length) {
    t.run.abstainReason =
      "No problem was raised by at least 2 separate people with quotes that check out and a strong fit with the feature. " +
      "Posting now would mean making up the story. Try a sharper feature or buyer description, or run again later.";
    await t.done("judge", "Not enough evidence: no posts written");
    return false;
  }
  await t.done("judge", `${good.length} problems backed by 2+ people (${checked - rejected}/${checked} quotes verified)`);
  return true;
}

// ---------- step 5: stories ----------

const StoriesSchema = z.object({
  stories: z.array(
    z.object({
      clusterId: z.string(),
      title: z.string(),
      persona: z.string(),
      situation: z.string(),
      tried: z.string(),
      broke: z.string(),
      resolution: z.string(),
      evidenceIds: z.array(z.string()),
      factIds: z.array(z.string()),
      keyClaim: z.string(),
    }),
  ),
});

async function writeStories(t: Tracker) {
  await t.start("stories", `${writer()} is writing one user story per problem`);
  const b = t.run.brief!;
  const good = t.run.clusters!.filter((c) => c.qualifies).slice(0, 3);
  const ev = new Map(t.run.evidence!.map((e) => [e.id, e]));
  const { data, usage } = await structured({
    effort: "high",
    schema: StoriesSchema,
    system:
      "You write short user stories from real evidence. A story describes the situation the quoted people are in, " +
      "what they tried, what went wrong, and how the feature solves it. " +
      "Describe the people as a type (\"a developer building a research agent\"), never as a named person, and never invent details they didn't say. " +
      "The resolution may only use the listed product facts; list their ids in factIds, never inside the text. Start each field with a capital letter. Plain words, no hype.",
    user:
      `Product: ${b.name}. Feature: ${b.featureSummary}\n\nProduct facts:\n` +
      b.facts.map((f) => `${f.id}: ${f.claim} (quote: "${f.quote}")`).join("\n") +
      "\n\nProblems with verified quotes:\n" +
      good
        .map(
          (c) =>
            `<problem id="${c.id}" pain="${c.pain}" who="${c.whoFeelsIt}">\n` +
            c.quotes
              .filter((q) => q.verified)
              .map((q) => `${q.evidenceId} (${PLATFORM_LABEL[ev.get(q.evidenceId)!.platform]}): "${q.quote}"`)
              .join("\n") +
            "\n</problem>",
        )
        .join("\n\n") +
      "\n\nWrite one story per problem. keyClaim is the single most important thing the story says the feature does, as one checkable sentence.",
  });
  t.tokens(usage);

  const factIds = new Set(b.facts.map((f) => f.id));
  const stories: (Story & { keyClaim: string })[] = data.stories
    .filter((s) => good.some((c) => c.id === s.clusterId))
    .map((s, i) => ({
      ...s,
      id: `S${i + 1}`,
      evidenceIds: s.evidenceIds.filter((id) => ev.has(id)),
      factIds: s.factIds.filter((id) => factIds.has(id)),
      checks: [],
    }));
  t.run.stories = stories;
  await t.done("stories", `${stories.length} stories`);
  return stories;
}

// ---------- step 6: verify claims with Olostep Answers ----------

async function verifyClaims(t: Tracker, stories: (Story & { keyClaim: string })[]) {
  await t.start("verify", "Checking each story's key claim on the live web");
  const b = t.run.brief!;
  await pool(stories, 3, async (s) => {
    try {
      const r = await olostep.answer(
        `Is this true about ${b.name} (${t.run.input.productUrl})? "${s.keyClaim}" ` +
          "Answer supported, unclear or contradicted, based on the product's own documentation or reliable sources.",
        { verdict: "supported, unclear or contradicted", explanation: "" },
      );
      t.credits(r.credits, "answers");
      const v = (r.json.verdict ?? "").toLowerCase();
      const verdict: ClaimCheck["verdict"] = v.includes("contradict")
        ? "contradicted"
        : v.includes("support")
          ? "supported"
          : "unclear";
      s.checks = [
        {
          claim: s.keyClaim,
          verdict,
          note: r.json.explanation && r.json.explanation !== "NOT_FOUND" ? r.json.explanation : "",
          sources: r.sources.slice(0, 5),
        },
      ];
      await t.log(`Claim for ${s.id}: ${verdict}`);
    } catch (e) {
      s.checks = [{ claim: s.keyClaim, verdict: "unclear", note: (e as Error).message, sources: [] }];
      await t.log(`Couldn't check the claim for ${s.id}: ${(e as Error).message}`);
    }
    await t.save();
  });
  const n = stories.filter((s) => s.checks[0]?.verdict === "supported").length;
  await t.done("verify", `${n} of ${stories.length} key claims supported`);
}

// ---------- step 7: posts ----------

const PostsSchema = z.object({
  posts: z.array(
    z.object({
      storyId: z.string(),
      x: z.string(),
      linkedin: z.string(),
      cardHeadline: z.string(),
      cardQuote: z.string(),
      cardQuoteEvidenceId: z.string(),
      factIdsUsed: z.array(z.string()),
      where: z.array(z.object({ place: z.string(), reason: z.string() })),
    }),
  ),
});

function utm(url: string, source: string, campaign: string) {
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

async function writePosts(t: Tracker, stories: (Story & { keyClaim: string })[]) {
  await t.start("posts", `${writer()} is writing posts; code rejects unsourced claims`);
  const b = t.run.brief!;
  const usable = stories.filter((s) => s.checks[0]?.verdict !== "contradicted");
  if (!usable.length) {
    t.run.abstainReason = "Every story's key claim was contradicted on the live web, so no posts were written.";
    await t.done("posts", "No posts: claims didn't hold up");
    return;
  }
  const ev = new Map(t.run.evidence!.map((e) => [e.id, e]));
  const { data, usage } = await structured({
    effort: "medium",
    schema: PostsSchema,
    system:
      "You write founder posts that open with a real problem people described, then show how the feature solves it. " +
      "Write as the founder, first person, plain and specific, no hype words, no emoji walls, at most 2 hashtags. " +
      "Only state product facts from the list, and list the ids you used. " +
      "Never claim a quote is from a customer. Paraphrase or quote the problem, but give every post a different opening line: no stock openers like \"I keep seeing\", and never start two posts the same way. " +
      "X post: at most 250 characters, no link (a link is added after it). LinkedIn post: 80 to 180 words, short paragraphs. " +
      "cardQuote must be copied exactly from one of the story's verified quotes.",
    user:
      `Product: ${b.name}: ${b.oneLiner}\n\nProduct facts:\n` +
      b.facts.map((f) => `${f.id}: ${f.claim}`).join("\n") +
      "\n\nStories:\n" +
      usable
        .map((s) => {
          const c = t.run.clusters!.find((c) => c.id === s.clusterId)!;
          const quotes = c.quotes
            .filter((q) => q.verified)
            .map((q) => `${q.evidenceId} (${PLATFORM_LABEL[ev.get(q.evidenceId)!.platform]}): "${q.quote}"`)
            .join("\n");
          return `<story id="${s.id}" title="${s.title}">\nWho: ${s.persona}\nSituation: ${s.situation}\nTried: ${s.tried}\nBroke: ${s.broke}\nResolution: ${s.resolution}\nVerified quotes:\n${quotes}\n</story>`;
        })
        .join("\n\n") +
      "\n\nWrite one post set per story. In `where`, suggest 2 or 3 specific places to share it " +
      "(a subreddit, Hacker News, X, LinkedIn, Indie Hackers) based on where these people talked, with one-line reasons.",
  });
  t.tokens(usage);

  const factIds = new Set(b.facts.map((f) => f.id));
  const posts: Post[] = [];
  for (const p of data.posts.filter((p) => usable.some((s) => s.id === p.storyId))) {
    const problems: string[] = [];
    const unknown = p.factIdsUsed.filter((id) => !factIds.has(id));
    if (unknown.length) problems.push(`uses facts that don't exist (${unknown.join(", ")})`);

    // Too long for X is a fixable problem: shorten it instead of holding the post back.
    let x = p.x.trim();
    if (xLength(x) > X_LIMIT) {
      const before = xLength(x);
      x = await shortenX(t, x);
      await t.log(`Shortened the ${p.storyId} X post from ${before} to ${xLength(x)} characters`);
    }

    // A card quote that isn't in its source is swapped for one of the story's verified quotes.
    let e = ev.get(p.cardQuoteEvidenceId);
    let cardQuote = p.cardQuote;
    if (!e || !quoteIsInSource(cardQuote, e.text)) {
      const story = usable.find((s) => s.id === p.storyId)!;
      const q = t.run.clusters!.find((c) => c.id === story.clusterId)?.quotes.find((q) => q.verified);
      e = q ? ev.get(q.evidenceId) : undefined;
      cardQuote = q?.quote ?? "";
    }
    posts.push({
      storyId: p.storyId,
      x,
      linkedin: p.linkedin,
      cardHeadline: p.cardHeadline,
      cardQuote,
      cardQuoteSource: e ? (e.author ? `${e.author} on ${PLATFORM_LABEL[e.platform]}` : `Posted on ${PLATFORM_LABEL[e.platform]}`) : "",
      where: p.where,
      link: utm(t.run.input.productUrl, "orbio", p.storyId.toLowerCase()),
      ...(problems.length ? { rejected: problems.join("; ") } : {}),
    });
  }
  t.run.posts = posts;
  const ok = posts.filter((p) => !p.rejected).length;
  await t.done("posts", `${ok} post sets ready${posts.length - ok ? `, ${posts.length - ok} flagged` : ""}`);
}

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

async function shortenX(t: Tracker, text: string) {
  try {
    const { data, usage } = await structured({
      effort: "low",
      schema: ShortSchema,
      system: "You shorten an X post without changing its meaning or adding anything. Keep the founder's voice and the facts. No link.",
      user: `Shorten this to at most 230 characters:\n\n${text}`,
    });
    t.tokens(usage);
    return trimToFit(data.x.trim());
  } catch {
    return trimToFit(text);
  }
}

// ---------- the whole run ----------

export async function runPipeline(run: Run) {
  const t = new Tracker(run);
  let current: StepId = "read";
  try {
    current = "read";
    await readProduct(t);
    current = "plan";
    await planSearches(t);
    current = "discover";
    await discover(t);
    current = "judge";
    const enough = await judge(t);
    if (!enough) {
      for (const s of ["stories", "verify", "posts"] as StepId[]) t.skip(s, "Skipped: not enough evidence");
      run.status = "abstained";
      await t.save();
      return;
    }
    current = "stories";
    const stories = await writeStories(t);
    current = "verify";
    await verifyClaims(t, stories);
    current = "posts";
    await writePosts(t, stories);
    run.status = run.posts?.some((p) => !p.rejected) ? "done" : "abstained";
    await t.save();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    run.steps[current] = { ...run.steps[current], status: "failed", detail: msg, endedAt: Date.now() };
    run.status = "failed";
    run.error = msg;
    await t.log(`Stopped: ${msg}`);
  }
}
