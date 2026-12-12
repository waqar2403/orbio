import Link from "next/link";
import { ArrowRight, ExternalLink, ShieldCheck } from "lucide-react";
import { OrbioLogo, OrbioMark } from "@/components/brand";
import { DotOrbit } from "@/components/dot-orbit";
import { EngineGlyph } from "@/components/engine-glyph";
import { Engine, type EngineStat, type EngineStep } from "@/components/home/engine";
import { Formats, type FormatItem } from "@/components/home/formats";
import { Showcase } from "@/components/home/showcase";
import { Compare, QueryPlan } from "@/components/home/widgets";
import { PlatformIcon } from "@/components/platform-icon";
import { runExists } from "@/lib/store";
import type { Platform } from "@/lib/types";

const PRIMARY =
  "inline-flex h-11 items-center gap-2 rounded-full bg-primary px-5 text-[15px] font-medium text-primary-foreground shadow-[0_8px_24px_-8px_rgba(37,99,235,0.6)] transition-transform hover:bg-primary/90 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none active:scale-[0.97]";
const SECONDARY =
  "inline-flex h-11 items-center gap-2 rounded-full border bg-background px-5 text-[15px] font-medium transition-transform hover:bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none active:scale-[0.97]";

// The sample run: a real Standard run on Olostep's own Answers API, 12 Dec 2026.
// Run files live in ./data, which is not in git, so link to the run only where it exists.
const SAMPLE_RUN = "d2716580";

const FEATURES = [
  ["4 Olostep endpoints", "Maps, Scrape, Search, Answers"],
  ["6 platforms", "X, Reddit, HN and more"],
  ["Word for word", "Every quote checked in code"],
  ["2+ people", "Behind every story"],
  ["4 formats", "Posts, images, carousels, video"],
];

const SOURCES: [Platform, string][] = [
  ["reddit", "r/aiagents"],
  ["reddit", "r/AI_Agents"],
  ["x", "X live search"],
  ["reddit", "r/SaaS"],
  ["hn", "Hacker News"],
  ["reddit", "r/startups"],
  ["indiehackers", "Indie Hackers"],
  ["producthunt", "Product Hunt"],
  ["stackoverflow", "Stack Overflow"],
  ["reddit", "r/LLMDevs"],
  ["reddit", "r/webdev"],
  ["reddit", "r/shopify"],
];

// Completed Olostep calls in the sample run, by endpoint (the run page shows the same counts).
const STEPS: EngineStep[] = [
  {
    endpoint: "Maps",
    calls: 1,
    job: "Picks the pages worth reading",
    detail: "Ranks the pages on your site against the feature, so Orbio reads the most relevant and skips blogs, translations and legal pages.",
  },
  {
    endpoint: "Scrape",
    calls: 15,
    job: "Reads the source text",
    detail: "Reads your pages, live X search results and, on Standard and Deep, full HN, Stack Overflow, Indie Hackers and Product Hunt threads.",
  },
  {
    endpoint: "Search",
    calls: 6,
    job: "Finds the conversations",
    detail: "Searches Reddit, Hacker News, Stack Overflow, Indie Hackers and Product Hunt for the problem you solve, never your product name.",
  },
  {
    endpoint: "Answers",
    calls: 3,
    job: "Checks each story's key claim",
    detail: "Looks up the claim on the live web and returns supported, unclear or contradicted, with sources. A contradicted story gets no posts.",
  },
];

const RUN_STATS: EngineStat[] = [
  { value: "25", label: "Olostep calls" },
  { value: "174", label: "Olostep credits" },
  { value: "43", label: "Conversations found" },
  { value: "14/15", label: "Quotes verified" },
  { value: "3", label: "Stories with posts" },
  { value: "7:40", label: "Minutes, start to finish" },
];

const FORMAT_ITEMS: FormatItem[] = [
  { name: "X and LinkedIn posts", line: "One of each per story, editable, with a link tagged by story." },
  { name: "Images", line: "A quote image and a proof image, in 16:9, 1:1 and 4:5." },
  { name: "Carousel", line: "5 or 6 slides, with a PDF for LinkedIn." },
  { name: "Video", line: "Under 30 seconds in 4:5, rendered on your machine with ffmpeg." },
  { name: "Scheduling", line: "Send to X or LinkedIn as a Postiz draft or scheduled post." },
];

const FAQ = [
  [
    "What does Olostep do in Orbio?",
    "All of the web work. Maps ranks the pages on your site against your feature. Scrape reads those pages, live X search results and, on Standard and Deep, full threads from Hacker News, Stack Overflow, Indie Hackers and Product Hunt. Search finds the conversations. Answers checks each story's key claim. DeepSeek or Claude plans the searches and writes the stories and posts.",
  ],
  [
    "Will it make up quotes or features?",
    "No. Code, not the model, checks every quote against the text Olostep returned and every product fact against your own pages, word for word. Anything that does not match is dropped, and posts may only claim facts that passed.",
  ],
  [
    "What if nobody talks about my problem?",
    "Orbio says so and writes nothing. A problem needs at least 2 different people before a story is written. A clear no is more useful than a made-up story.",
  ],
  [
    "Does it post for me?",
    "Not on its own. Connect Postiz and you can send any post to X or LinkedIn as a draft or a scheduled post, with the media you pick. You decide what goes out and when.",
  ],
  [
    "How long does a run take?",
    "Quick takes 3 to 5 minutes and 80 to 130 Olostep credits. Standard takes 6 to 9 minutes and 150 to 250 credits. Deep takes 9 to 15 minutes and 300 to 450 credits. Our Standard run on the Olostep Answers API took 7 minutes 40 seconds and 174 credits.",
  ],
  [
    "Why is the sample run about Olostep?",
    "Orbio's web research runs on Olostep, so we pointed it at Olostep's own Answers API. One Standard run found 43 conversations and 4 problems backed by 2 or more people, then wrote 3 stories with posts and media. Every quote in it links to where it was said.",
  ],
];

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="text-sm font-medium text-brand">{children}</p>;
}

function TwoTone({ a, b, className }: { a: string; b: string; className?: string }) {
  return (
    <h2 className={`text-4xl leading-[1.02] font-semibold tracking-[-0.035em] text-balance sm:text-5xl lg:text-6xl ${className ?? ""}`}>
      {a}
      <br />
      <span className="text-muted-foreground/60">{b}</span>
    </h2>
  );
}

export default function Home() {
  const sampleHref = runExists(SAMPLE_RUN) ? `/runs/${SAMPLE_RUN}` : undefined;
  return (
    <div className="min-h-dvh overflow-x-clip bg-background">
      <header className="sticky top-0 z-30 border-b border-border/60 bg-background/80 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between px-5 sm:px-8">
          <Link href="/" aria-label="Orbio home">
            <OrbioLogo />
          </Link>
          <nav className="hidden items-center gap-7 text-sm text-muted-foreground md:flex">
            <a href="#engine" className="hover:text-foreground">Engine</a>
            <a href="#research" className="hover:text-foreground">Research</a>
            <a href="#checks" className="hover:text-foreground">Checks</a>
            <a href="#formats" className="hover:text-foreground">Formats</a>
            <a href="#faq" className="hover:text-foreground">FAQ</a>
          </nav>
          <div className="flex items-center gap-4">
            <Link href="/dashboard" className="hidden text-sm font-medium text-brand hover:underline sm:block">
              Dashboard
            </Link>
            <Link href="/research/new" className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 text-sm font-medium text-primary-foreground transition-transform hover:bg-primary/90 active:scale-[0.97]">
              Start a run
            </Link>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section className="relative">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 -top-60 flex justify-center opacity-70 [mask-image:radial-gradient(ellipse_52%_48%_at_50%_50%,transparent_38%,black_58%,transparent_82%)]">
            <DotOrbit className="w-[900px] max-w-none" />
          </div>
          <div className="relative mx-auto max-w-4xl px-5 pt-16 pb-14 text-center sm:px-8 sm:pt-24">
            <a
              href="#engine"
              className="surface-engine inline-flex max-w-full items-center gap-2 rounded-full py-1.5 pr-3 pl-2.5 text-xs font-medium shadow-[0_6px_20px_-8px_rgba(5,10,26,0.6)] transition-transform focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none active:scale-[0.97]"
            >
              <EngineGlyph />
              <span className="truncate">Runs on Olostep: Maps, Scrape, Search, Answers</span>
              <ArrowRight className="size-3 shrink-0 text-white/60" />
            </a>
            <h1 className="mt-6 text-5xl leading-[0.98] font-semibold tracking-[-0.045em] text-balance sm:text-7xl lg:text-[84px]">
              AI content engine
              <br />
              <span className="text-muted-foreground/55">for your startup.</span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-pretty text-muted-foreground">
              <span className="font-medium text-foreground">Orbio finds people describing the problem you solve, using live web data from Olostep.</span> It turns their
              words into posts, images, carousels and videos, and checks every quote and product fact word for word.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link href="/research/new" className={PRIMARY}>
                Start a run <ArrowRight className="size-4" />
              </Link>
              <Link href={sampleHref ?? "/runs"} className={SECONDARY}>
                {sampleHref ? "See the Olostep run" : "See your runs"}
              </Link>
            </div>
            <p className="mt-5 inline-flex items-center gap-1.5 text-sm text-muted-foreground">
              <ShieldCheck className="size-4 text-brand" /> Every quote links to where it was said
            </p>
            <p className="mt-1.5 text-xs text-muted-foreground/80">6 platforms · 4 formats · 3 to 15 minutes a run</p>
          </div>
        </section>

        {/* Tour */}
        <section id="tour" aria-label="Product tour" className="scroll-mt-20 pb-6">
          <Showcase />
        </section>

        {/* Feature strip */}
        <section aria-label="At a glance" className="mx-auto max-w-6xl px-5 pt-14 sm:px-8">
          <ul className="grid grid-cols-2 border-y sm:grid-cols-3 lg:grid-cols-5">
            {FEATURES.map(([t, s], i) => (
              <li key={t} className={`px-4 py-6 text-center ${i === 4 ? "col-span-2 border-t sm:col-span-1 sm:border-t-0" : ""} ${i % 2 ? "border-l" : ""} ${i > 0 ? "lg:border-l" : ""} ${i >= 2 && i < 4 ? "border-t sm:border-t-0" : ""} ${i === 3 ? "sm:border-l-0 lg:border-l" : ""}`}>
                <div className="font-medium">{t}</div>
                <div className="mt-0.5 text-sm text-muted-foreground">{s}</div>
              </li>
            ))}
          </ul>
        </section>

        {/* Marquee */}
        <section aria-label="Where Orbio listens" className="relative mt-8 mb-24 overflow-hidden py-2 [mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)] sm:mb-32">
          <ul className="flex w-max animate-marquee gap-2">
            {[...SOURCES, ...SOURCES].map((s, i) => (
              <li key={i} aria-hidden={i >= SOURCES.length} className="inline-flex items-center gap-2 rounded-full border bg-background px-4 py-1.5 text-sm whitespace-nowrap text-muted-foreground">
                <PlatformIcon platform={s[0]} className="size-3.5" />
                {s[1]}
              </li>
            ))}
          </ul>
        </section>

        {/* Engine */}
        <Engine
          eyebrow="The engine"
          headlineA="The engine runs on Olostep."
          headlineB="Not on the model's memory."
          body="Olostep does the web work in every run: it reads your site, finds the conversations and checks each story's key claim. DeepSeek or Claude plans the searches and writes. Code checks every quote and fact against the text Olostep returned, word for word."
          steps={STEPS}
          inputLabel="Your product URL"
          outputLabel="Posts, images, carousels, video"
          runLabel="Our last Standard run, pointed at Olostep's own Answers API"
          runHref={sampleHref}
          stats={RUN_STATS}
        />

        {/* Research */}
        <section id="research" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24 text-center sm:px-8 sm:py-32">
          <Eyebrow>Research</Eyebrow>
          <TwoTone a="Search the problem." b="Never your product name." className="mt-3" />
          <p className="mx-auto mt-5 max-w-2xl text-lg text-pretty text-muted-foreground">
            Buyers talk about the problem before they know your product exists. Orbio plans searches from four angles: the pain, the workarounds, complaints
            about alternatives and how-to questions. On Deep, a second round uses the exact phrases people wrote.
          </p>
          <div className="mt-12 text-left">
            <QueryPlan />
          </div>
        </section>

        {/* Checks */}
        <section id="checks" className="scroll-mt-20 border-y bg-muted/40">
          <div className="mx-auto max-w-6xl px-5 py-24 text-center sm:px-8 sm:py-32">
            <Eyebrow>Checks</Eyebrow>
            <TwoTone a="No made-up quotes." b="No made-up features." className="mt-3" />
            <p className="mx-auto mt-5 max-w-2xl text-lg text-pretty text-muted-foreground">
              Code, not the model, checks every quote and product fact. A quote stays only if it appears word for word in its source. Posts can only claim facts
              quoted on your own pages, and a problem needs at least 2 different people before Orbio writes a story.
            </p>
            <div className="mt-12 text-left">
              <Compare />
            </div>
          </div>
        </section>

        {/* Quote */}
        <section aria-label="A quote from the sample run" className="mx-auto max-w-4xl px-5 py-24 text-center sm:px-8 sm:py-32">
          <p className="text-sm text-muted-foreground">Found with Olostep in a real run, quoted word for word</p>
          <blockquote className="mt-6 text-3xl leading-snug font-medium tracking-tight text-balance sm:text-[40px]">
            &ldquo;Building an agent that needs live web data, the fetch part keeps killing it&rdquo;
          </blockquote>
          <p className="mt-6 text-sm">
            <a
              href="https://www.reddit.com/r/aiagents/comments/1u91oze/building_an_agent_that_needs_live_web_data_the/"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 font-medium hover:underline"
            >
              <PlatformIcon platform="reddit" className="size-4" /> A developer on r/aiagents <ExternalLink className="size-3.5 text-muted-foreground" />
            </a>
            <span className="text-muted-foreground"> · quoted in story 1&apos;s post, image and video</span>
          </p>
        </section>

        {/* Formats */}
        <section id="formats" className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-24 sm:px-8 sm:pb-32">
          <div className="text-center">
            <Eyebrow>Formats</Eyebrow>
            <TwoTone a="Every format, one run." b="Made from checked quotes." className="mt-3" />
            <p className="mx-auto mt-5 max-w-2xl text-lg text-pretty text-muted-foreground">
              Every story gets an X post and a LinkedIn post. From the same checked quotes, Orbio makes quote and proof images, a carousel and, in one click, a
              short video. No stock photos and no AI generated pictures.
            </p>
          </div>
          <div className="mt-12">
            <Formats items={FORMAT_ITEMS} />
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="mx-auto max-w-3xl scroll-mt-20 px-5 pb-24 sm:px-8 sm:pb-32">
          <h2 className="text-center text-4xl font-semibold tracking-[-0.035em]">Questions</h2>
          <div className="mt-10 divide-y rounded-2xl border">
            {FAQ.map(([q, a]) => (
              <details key={q} className="group p-5 [&_summary::-webkit-details-marker]:hidden">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium">
                  {q}
                  <span className="grid size-6 shrink-0 place-items-center rounded-full border text-muted-foreground transition-transform duration-200 group-open:rotate-45">+</span>
                </summary>
                <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="px-5 pb-20 sm:px-8">
          <div className="relative mx-auto max-w-6xl overflow-hidden rounded-[32px] bg-brand px-8 py-16 text-center text-brand-foreground sm:py-24">
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(255,255,255,0.25)_1.3px,transparent_1.8px)] [background-size:14px_14px] [mask-image:radial-gradient(ellipse_at_center,transparent_30%,black_85%)]" />
            <OrbioMark className="relative mx-auto size-12" tone="dark" />
            <h2 className="relative mt-6 text-4xl font-semibold tracking-[-0.035em] text-balance sm:text-5xl">Point Orbio at your startup.</h2>
            <p className="relative mx-auto mt-3 max-w-lg text-pretty text-brand-foreground/80">
              Add your website and one feature. Orbio finds people with the problem, checks every quote and makes the posts and media. A run takes 3 to 15 minutes.
            </p>
            <Link
              href="/research/new"
              className="relative mt-8 inline-flex h-11 items-center gap-2 rounded-full bg-white px-5 text-[15px] font-medium text-foreground transition-transform hover:bg-white/90 focus-visible:ring-[3px] focus-visible:ring-white/50 focus-visible:outline-none active:scale-[0.97]"
            >
              Start a run <ArrowRight className="size-4" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto grid max-w-6xl gap-8 px-5 py-10 text-sm sm:px-8 md:grid-cols-[minmax(0,1fr)_auto]">
          <div>
            <OrbioLogo />
            <p className="mt-3 max-w-sm text-muted-foreground">
              The AI content engine for your startup. Every quote and product fact comes from the live web through Olostep.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-12 gap-y-2 text-muted-foreground">
            <Link href="/dashboard" className="hover:text-foreground">Dashboard</Link>
            <a href="#engine" className="hover:text-foreground">Engine</a>
            <Link href="/research/new" className="hover:text-foreground">New research</Link>
            <a href="#formats" className="hover:text-foreground">Formats</a>
            <Link href="/posts" className="hover:text-foreground">Posts</Link>
            <a href="#faq" className="hover:text-foreground">FAQ</a>
          </div>
          <p className="text-xs text-muted-foreground md:col-span-2">
            Web research and claim checks by Olostep Maps, Scrape, Search and Answers. Writing by DeepSeek or Claude. Drafts and scheduled posts through Postiz.
            Built for the Agents at Work hackathon.
          </p>
        </div>
      </footer>
    </div>
  );
}
