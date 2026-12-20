import { hostname } from "./format";
import { autoScheduleFinished } from "./auto-schedule";
import { z } from "zod";
import { checkPost, inTime, opening, planSlots, timeToWrite, usableStories, utm, writePost, type Draft, type Slot } from "./content";
import { before, researchEnd } from "./limits";
import { provider, structured } from "./llm";

const writer = () => provider()?.name ?? "The model";
import * as olostep from "./olostep";
import { parseXSearch } from "./xposts";
import { githubIssueSearch, parseGitHubIssues } from "./github-issues";
import { quoteIsInSource } from "./quotes";
import { classifyLink, type CustomLink } from "./links";
import { saveRun } from "./store";
import { NETS,
  ALL_SOURCES,
  DEFAULT_TONES,
  DEPTHS,
  POST_COUNT,
  PLATFORM_LABEL,
  SOURCE_GROUPS,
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
  quora: ["quora.com"],
  github: ["github.com"],
  reviews: ["g2.com", "capterra.com", "trustradius.com"],
  web: [],
};

// GitHub search also returns repos and READMEs: keep only issues and discussions, where users report problems.
const GITHUB_THREAD = /^https?:\/\/github\.com\/[^/]+\/[^/]+\/(issues|discussions)\/\d+/i;

const sourcesOf = (run: Run): Platform[] => {
  const picked = (run.input.sources ?? []).filter((p) => ALL_SOURCES.includes(p));
  return picked.length ? picked : ALL_SOURCES;
};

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
  // Under a time limit the pages share the text of a Quick run's two, so the model reads it just as fast.
  const maxChars = t.run.deadline ? Math.min(25_000, Math.floor(50_000 / urls.length)) : 25_000;
  const pages = await pool(urls, 4, async (u) => {
    try {
      const p = await olostep.scrape(u, { maxChars });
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

const PLATFORMS = ["x", "reddit", "hn", "indiehackers", "producthunt", "stackoverflow", "quora", "github", "reviews"] as const;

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
  "- quora: a plain question someone outside the field would ask, 6 to 14 words.\n" +
  "- github: an issue title a user files when something breaks: the error or symptom plus the library or tool involved, 4 to 10 words.\n" +
  "- reviews: one tool buyers use today, from the list of alternatives, plus the complaint, 3 to 8 words (for example: ToolName pricing unpredictable at scale).\n" +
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
  const allowed = new Set(sourcesOf(t.run));
  const candidates = raw.filter((q) => {
    if (!allowed.has(q.platform)) return false;
    const n = normQ(q.query);
    const words = n.split(" ").filter(Boolean);
    if (words.length < 2 || words.length > 14) return false;
    return !(n.includes(name) || (nameWords.length && nameWords.every((w) => n.includes(w))));
  });
  const used = new Set<(typeof raw)[number]>();
  const position = new Map<(typeof raw)[number], number>();
  const tryKeep = (q: (typeof raw)[number]) => {
    if (used.has(q) || kept.length >= limit || (perPlatform[q.platform] ?? 0) >= cap) return false;
    const set = new Set(normQ(q.query).split(" ").filter(Boolean));
    const dup = sets.some((s) => {
      const inter = [...set].filter((w) => s.has(w)).length;
      return inter / Math.min(set.size, s.size) > 0.75;
    });
    if (dup) return false;
    let query = q.query.trim();
    if (q.platform === "x" && !/lang:/.test(query)) query += " lang:en";
    const item = { ...q, query };
    kept.push(item);
    position.set(item, raw.indexOf(q));
    used.add(q);
    sets.push(set);
    perPlatform[q.platform] = (perPlatform[q.platform] ?? 0) + 1;
    return true;
  };
  // First one search from each kind of source the run uses, so a short run still reaches
  // issues, reviews and Q&A, not only social sites. Then the rest in the model's order.
  if (round === 1) for (const g of SOURCE_GROUPS) candidates.find((q) => g.platforms.includes(q.platform) && tryKeep(q));
  for (const q of candidates) tryKeep(q);
  return kept
    .sort((a, b) => position.get(a)! - position.get(b)!)
    .map((q) => ({ platform: q.platform, query: q.query, why: q.why, angle: q.angle, round }));
}

async function planSearches(t: Tracker) {
  const d = depthOf(t);
  await t.start("plan", `${writer()} is planning where buyers talk about this problem`);
  const b = t.run.brief!;
  const sources = sourcesOf(t.run);
  const social = (["x", "reddit"] as Platform[]).filter((p) => sources.includes(p));
  const { data, usage } = await structured({
    effort: "medium",
    schema: PlanSchema,
    system: "You plan searches that find real people describing a problem in their own words. " + QUERY_RULES,
    user:
      `Product (never search for it): ${b.name}: ${b.oneLiner}\nFeature: ${b.featureSummary}\nBuyer: ${t.run.input.buyer}\n` +
      `Problems it solves:\n- ${b.problemsSolved.join("\n- ")}\n` +
      (b.alternatives?.length ? `What buyers use today: ${b.alternatives.join(", ")}\n` : "") +
      `\nSearch only these sources: ${sources.join(", ")}.\n` +
      `Write ${d.queries + 4} searches spread across them, with at least one for each of these groups: ` +
      SOURCE_GROUPS.filter((g) => g.platforms.some((p) => sources.includes(p)))
        .map((g) => `${g.label} (${g.platforms.filter((p) => sources.includes(p)).join(", ")})`)
        .join("; ") +
      ". " +
      (social.length ? `Give ${social.map((p) => PLATFORM_LABEL[p]).join(" and ")} at least ${Math.max(2, Math.floor(d.queries / 4))} each. ` : "") +
      "Use every angle at least once.",
  });
  t.tokens(usage);
  // Each whole site the user added is searched once, in place of a planned search, so credits stay the same.
  const sites = (t.run.input.links ?? []).filter((l) => classifyLink(l)?.kind === "site").length;
  t.run.queries = tidyPlan(t, data.queries, Math.max(3, d.queries - sites), 1);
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

// Sites Olostep can open in full on this account. Reddit needs approval, and Quora and review sites
// sit behind sign-in walls, so those stay as search snippets.
const READABLE: Platform[] = ["hn", "stackoverflow", "github", "indiehackers", "producthunt"];

// A call that is still out this long after research time ends is given up.
const GRACE_MS = 15_000;

// Runs searches four at a time. The first `keep` always run; the rest don't start after `stopAt`.
// Returns the searches that were skipped.
async function runQueries(
  t: Tracker,
  queries: PlannedQuery[],
  add: (e: Omit<Evidence, "id">) => void,
  save: () => Promise<void>,
  { stopAt, keep = 0 }: { stopAt?: number; keep?: number } = {},
) {
  const d = depthOf(t);
  const skipped: PlannedQuery[] = [];
  await pool(queries, 4, async (q) => {
    const extra = queries.indexOf(q) >= keep;
    if (extra && stopAt && Date.now() >= stopAt) {
      skipped.push(q);
      return;
    }
    const cut = <T>(work: Promise<T>) => (extra ? before(stopAt && stopAt + GRACE_MS, work) : work);
    try {
      if (q.platform === "x") {
        const searchX = async (query: string) => {
          const p = await cut(olostep.scrape(`https://x.com/search?q=${encodeURIComponent(query)}&f=live`, { waitMs: 3000, maxChars: 60_000 }));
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
      } else if (q.platform === "github") {
        // Web search mostly returns GitHub code pages, so read GitHub's own issue search instead.
        const p = await cut(olostep.scrape(githubIssueSearch(q.query), { waitMs: 1500 }));
        t.credits(p.credits, "scrapes");
        let issues = parseGitHubIssues(p.markdown);
        if (!issues.length) {
          // Fall back to Olostep Search and keep only issue and discussion pages.
          const r = await cut(olostep.search(q.query, { includeDomains: DOMAINS.github, limit: d.perSearch * 2 }));
          t.credits(r.credits, "searches");
          issues = r.links.filter((l) => GITHUB_THREAD.test(l.url));
        }
        issues.slice(0, d.perSearch).forEach((l) =>
          add({ platform: "github", url: l.url, title: l.title, text: `${l.title}\n${l.description}`.slice(0, 5000), query: q.query }),
        );
        await t.log(`GitHub issues "${q.query}": ${Math.min(issues.length, d.perSearch)} issues`);
      } else {
        const r = await cut(olostep.search(q.query, { includeDomains: DOMAINS[q.platform], limit: d.perSearch }));
        t.credits(r.credits, "searches");
        const links = r.links;
        links.forEach((l) =>
          add({
            platform: q.platform,
            url: l.url,
            title: l.title,
            text: `${l.title}\n${l.description}`.slice(0, 5000),
            query: q.query,
          }),
        );
        await t.log(`${PLATFORM_LABEL[q.platform]} "${q.query}": ${links.length} results`);
      }
    } catch (e) {
      await t.log(`${PLATFORM_LABEL[q.platform]} "${q.query}" failed: ${(e as Error).message}`);
    }
    await save();
  });
  return skipped;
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

  // Under a time limit, the extra work of Standard and Deep runs only fills the research time left.
  const stopAt = researchEnd(t.run);
  const late = (marginMs = 0) => !!stopAt && Date.now() >= stopAt - marginMs;
  const skipped = await runQueries(t, t.run.queries!, add, save, { stopAt, keep: DEPTHS.quick.queries });
  await readLinks(t, add);
  await save();

  // Deep runs: a second round written from the exact words people used in round one.
  if (d.followUp && found.length && late(30_000)) await t.log("Out of research time: the second round of searches was skipped");
  else if (d.followUp && found.length) {
    await t.log(`${writer()} is writing follow-up searches from the words people used`);
    const b = t.run.brief!;
    const sample = found
      .slice(0, 40)
      .map((e) => `- [${PLATFORM_LABEL[e.platform]}] ${e.text.replace(/\s+/g, " ").slice(0, 220)}`)
      .join("\n");
    try {
      const { data, usage } = await before(stopAt, structured({
        effort: "low",
        schema: FollowSchema,
        system: "You refine searches using the phrases real buyers used. " + QUERY_RULES,
        user:
          `Product (never search for it): ${b.name}. Buyer: ${t.run.input.buyer}\nFeature: ${b.featureSummary}\n\n` +
          `Sources to use: ${sourcesOf(t.run).join(", ")}\n` +
      `Searches already run:\n${t.run.queries!.map((q) => `- ${q.platform}: ${q.query}`).join("\n")}\n\n` +
          `What people wrote:\n${sample}\n\n` +
          `Write ${d.followUp + 3} new searches that reuse the strongest phrases people used about the problem. Do not repeat a search already run.`,
      }));
      t.tokens(usage);
      const extra = tidyPlan(t, data.queries, d.followUp, 2);
      t.run.queries = [...t.run.queries!, ...extra];
      await t.log(`Round two: ${extra.length} searches`);
      skipped.push(...(await runQueries(t, extra, add, save, { stopAt })));
    } catch (e) {
      await t.log(`Round two skipped: ${(e as Error).message}`);
    }
  }

  // Read the most promising threads in full, so quotes come from real comments, not search snippets.
  if (d.threads && late()) await t.log("Out of research time: no threads were read in full");
  else if (d.threads) {
    // Take threads round-robin across sites so one site doesn't use up the budget.
    const queues = READABLE.map((p) => found.filter((e) => e.platform === p));
    const picks: Evidence[] = [];
    while (picks.length < d.threads && queues.some((q) => q.length)) for (const q of queues) if (q.length && picks.length < d.threads) picks.push(q.shift()!);
    if (picks.length) await t.log(`Reading ${picks.length} threads in full with Olostep`);
    let read = 0;
    let notRead = 0;
    // Shorter threads under a time limit keep the judging step quick.
    const keepChars = t.run.deadline ? 4000 : 9000;
    await pool(picks, 4, async (e) => {
      if (late()) {
        notRead++;
        return;
      }
      try {
        const p = await before(stopAt && stopAt + GRACE_MS, olostep.scrape(e.url, { maxChars: 40_000 }));
        t.credits(p.credits, "scrapes");
        const text = cleanThread(p.markdown).slice(0, keepChars);
        if (text.length > e.text.length) {
          e.text = `${e.title}\n${text}`;
          read++;
        }
      } catch (err) {
        await t.log(`Couldn't read ${hostname(e.url)}: ${(err as Error).message}`);
      }
    });
    await t.log(`Read ${read} of ${picks.length} threads in full${notRead ? `; ${notRead} not started, out of research time` : ""}`);
  }
  if (skipped.length) {
    t.run.queries = t.run.queries!.filter((q) => !skipped.includes(q));
    await t.log(`Out of research time: skipped ${skipped.length} of the planned searches`);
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

// The user's own sources: see links.ts for what each kind of link costs.
async function readLinks(t: Tracker, add: (e: Omit<Evidence, "id">) => void) {
  const links = (t.run.input.links ?? []).map(classifyLink).filter((l): l is CustomLink => !!l);
  if (!links.length) return;
  const d = depthOf(t);
  // Sites are searched with the first planned search about the pain, minus X's search operators.
  const base = t.run.queries!.find((q) => q.platform !== "x" && q.angle === "pain") ?? t.run.queries!.find((q) => q.platform !== "x");
  const phrase = (base?.query ?? t.run.brief!.problemsSolved[0] ?? t.run.input.feature).replace(/"|lang:\w+|-filter:\w+|\bOR\b/g, " ").replace(/\s+/g, " ").trim();
  await t.log(`Reading ${links.length} of your own ${links.length === 1 ? "source" : "sources"}`);
  await pool(links, 3, async (l) => {
    try {
      if (l.kind === "repo") {
        const p = await olostep.scrape(githubIssueSearch(`repo:${l.repo} sort:comments-desc`), { waitMs: 1500 });
        t.credits(p.credits, "scrapes");
        const issues = parseGitHubIssues(p.markdown).slice(0, d.perSearch);
        issues.forEach((i) => add({ platform: "github", url: i.url, title: i.title, text: `${i.title}\n${i.description}`, query: `repo:${l.repo}` }));
        await t.log(`Your source ${l.repo}: ${issues.length} issues`);
      } else if (l.kind === "site") {
        const r = await olostep.search(phrase, { includeDomains: [l.host], limit: d.perSearch });
        t.credits(r.credits, "searches");
        r.links.forEach((x) => add({ platform: "web", url: x.url, title: x.title, text: `${x.title}\n${x.description}`.slice(0, 5000), query: phrase }));
        await t.log(`Your source ${l.host}: ${r.links.length} results`);
      } else {
        const p = await olostep.scrape(l.url, { maxChars: 40_000 });
        t.credits(p.credits, "scrapes");
        const title = (/^#\s+(.+)$/m.exec(p.markdown)?.[1] ?? l.host).replace(/[*_`]/g, "").trim();
        const text = cleanThread(p.markdown).slice(0, 9000);
        add({ platform: "web", url: l.url, title, text: `${title}\n${text}`, query: "your link" });
        await t.log(`Your source ${l.host}: read ${text.length.toLocaleString()} characters`);
      }
    } catch (e) {
      await t.log(`Couldn't read your source ${l.url}: ${(e as Error).message}`);
    }
  });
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
      "On review sites, quote only what a reviewer wrote, never the site's own summaries. On GitHub, quote the person reporting the problem, not maintainers' replies. " +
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
  const b = t.run.brief!;
  // Under a time limit each check gets 30 seconds, and none start with under 2 minutes left. A check takes
  // about 20 seconds and is paid for even when it is cut off, so with less time than that none start.
  // A claim that wasn't checked counts as unclear, which still allows posts.
  const stopAt = t.run.deadline && Math.min(Date.now() + 30_000, t.run.deadline - 120_000);
  if (stopAt && stopAt - Date.now() < 20_000) {
    for (const s of stories) s.checks = [{ claim: s.keyClaim, verdict: "unclear", note: "Not checked: the run was short on time.", sources: [] }];
    t.skip("verify", "Skipped: not enough time left to check claims");
    await t.save();
    return;
  }
  await t.start("verify", "Checking each story's key claim on the live web");
  await pool(stories, 3, async (s) => {
    try {
      const r = await before(stopAt, olostep.answer(
        `Is this true about ${b.name} (${t.run.input.productUrl})? "${s.keyClaim}" ` +
          "Answer supported, unclear or contradicted, based on the product's own documentation or reliable sources.",
        { verdict: "supported, unclear or contradicted", explanation: "" },
      ));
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

// ---------- step 7: posts ----------

// Write the number of posts asked for. Each takes one problem and one angle on it.
async function writePosts(t: Tracker) {
  await t.start("posts", "Writing your posts");
  const usable = usableStories(t.run);
  if (!usable.length) {
    t.run.abstainReason = "Every story's key claim was contradicted on the live web, so no posts were written.";
    await t.done("posts", "No posts: claims didn't hold up");
    return null;
  }
  const count = Math.min(POST_COUNT.max, Math.max(POST_COUNT.min, t.run.input.postCount ?? usable.length));
  const tones = t.run.input.tones ?? DEFAULT_TONES;
  const openings: string[] = [];
  const drafts = (
    await pool(planSlots(usable, count, 1), 4, async (slot) => {
      try {
        const d = await inTime(t.run.deadline, writePost(t.run, { slot, tones, avoidOpenings: [...openings] }));
        t.tokens(d.usage);
        openings.push(opening(d.post.x));
        return d;
      } catch (e) {
        await t.log(`Couldn't write ${slot.id}: ${(e as Error).message}`);
        return null;
      }
    })
  ).filter((d): d is NonNullable<typeof d> => !!d);
  await t.done("posts", `${drafts.length} drafts written`);
  return { drafts, usable, tones, count, openings };
}

// ---------- step 8: quality check ----------

// Every draft gets a strict second read. A draft that falls short is written again with the notes,
// up to 3 attempts; one that is still off-topic or ungrounded is dropped, and its place is filled
// once with a new problem and angle. Users only ever see the posts that came through.
async function checkPosts(t: Tracker, w: NonNullable<Awaited<ReturnType<typeof writePosts>>>) {
  await t.start("review", "Polishing your posts");
  const job = (slot: Slot) => ({ slot, tones: w.tones, avoidOpenings: w.openings.filter((o) => o !== undefined) });
  const run = async (slot: Slot, draft?: Draft) => {
    try {
      const c = await checkPost(t.run, job(slot), draft, t.run.deadline);
      t.tokens(c.usage);
      await t.log(`Quality check on ${slot.id} (${slot.angle}): ${c.passed ? "passed" : c.held ? "dropped" : "kept the best version"} after ${c.attempts} ${c.attempts === 1 ? "attempt" : "attempts"}, score ${c.score}`);
      return c.held ? null : c.post;
    } catch (e) {
      // If the check itself fails, a draft with no known problems still goes out.
      await t.log(`Quality check on ${slot.id} didn't finish: ${(e as Error).message}`);
      return draft && !draft.problems.length ? draft.post : null;
    }
  };
  const kept = (await pool(w.drafts, 4, (d) => run(d.slot, d))).filter((p): p is Post => !!p);
  const missing = w.count - kept.length;
  if (missing > 0 && !timeToWrite(t.run.deadline)) {
    await t.log(`No time left to replace ${missing} dropped ${missing === 1 ? "post" : "posts"}`);
  } else if (missing > 0) {
    await t.log(`Writing ${missing} more ${missing === 1 ? "post" : "posts"} to replace the ones that were dropped`);
    const extra = planSlots(w.usable, missing, w.count + 1, [...kept, ...w.drafts.map((d) => d.post)]);
    kept.push(...(await pool(extra, 4, (slot) => run(slot))).filter((p): p is Post => !!p));
  }
  // Number the delivered posts P1, P2 and so on, in order.
  kept.forEach((p, i) => {
    p.id = `P${i + 1}`;
    p.link = utm(t.run.input.productUrl, "orbio", p.id.toLowerCase());
    // With different counts per network, the first posts go to both and the rest only to the network that asked for more.
    const counts = t.run.input.postCounts;
    const nets = counts ? NETS.filter((n) => i < counts[n]) : NETS;
    if (nets.length === 1) p.nets = nets;
  });
  t.run.posts = kept;
  await t.done("review", `${kept.length} ${kept.length === 1 ? "post" : "posts"} ready`);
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
      for (const s of ["stories", "verify", "posts", "review"] as StepId[]) t.skip(s, "Skipped: not enough evidence");
      run.status = "abstained";
      await t.save();
      return;
    }
    current = "stories";
    const stories = await writeStories(t);
    current = "verify";
    await verifyClaims(t, stories);
    current = "posts";
    const written = await writePosts(t);
    current = "review";
    if (written?.drafts.length) await checkPosts(t, written);
    else t.skip("review", "Skipped: no posts to check");
    run.status = run.posts?.some((p) => !p.rejected) ? "done" : "abstained";
    if (run.status === "abstained" && !run.abstainReason) {
      run.abstainReason = "Orbio couldn't write posts that met its quality bar from this research. Try a Standard or Deep run, or a more specific feature.";
    }
    await t.save();
    // The owner's auto-schedule agent, if it's on, puts the new posts in the planner.
    if (run.status === "done") {
      try {
        const auto = await autoScheduleFinished(run);
        if (auto?.scheduled.length) await t.log(`Auto-schedule agent: ${auto.scheduled.length} posts added to the planner`);
      } catch (e) {
        await t.log(`Auto-schedule agent skipped: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    run.steps[current] = { ...run.steps[current], status: "failed", detail: msg, endedAt: Date.now() };
    run.status = "failed";
    run.error = msg;
    // If the run was deleted, this write fails too, and the run simply ends.
    await t.log(`Stopped: ${msg}`).catch(() => {});
  }
}
