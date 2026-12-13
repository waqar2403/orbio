import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { ArrowRight, ExternalLink, FileText, Search, ShieldCheck, SquarePen } from "lucide-react";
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
// The sample run: a real Standard run on Olostep's own Answers API, 12 Dec 2026.
// Link to the sample only when its run is available in this installation.
const SAMPLE_RUN = "555b4425"; // the Linear sample in the demo account

const FEATURES = [
  ["Product facts", "From your site and docs"],
  ["Real conversations", "Social, Q&A, GitHub and reviews"],
  ["Verified quotes", "Matched to the original text"],
  ["Quality checked", "Weak posts are written again"],
  ["Social content", "Posts, images, carousels and video"],
];

const SOURCES: [Platform, string][] = [
  ["reddit", "r/aiagents"],
  ["github", "GitHub issues"],
  ["x", "X live search"],
  ["reviews", "G2 reviews"],
  ["hn", "Hacker News"],
  ["reddit", "r/SaaS"],
  ["stackoverflow", "Stack Overflow"],
  ["reviews", "Capterra reviews"],
  ["indiehackers", "Indie Hackers"],
  ["quora", "Quora"],
  ["github", "GitHub discussions"],
  ["producthunt", "Product Hunt"],
  ["reddit", "r/LLMDevs"],
  ["reviews", "TrustRadius reviews"],
];

const STEPS: EngineStep[] = [
  {
    icon: FileText,
    source: "Your website",
    job: "Read the product pages",
    detail: "Orbio finds the pages and docs that explain your feature. It saves the exact passages that back up each product fact.",
  },
  {
    icon: Search,
    source: "Conversations, issues, reviews",
    job: "Find recurring problems",
    detail: "It searches social posts, communities, Q&A sites, GitHub issues and review sites for questions, complaints and workarounds that point to the same problem.",
  },
  {
    icon: ShieldCheck,
    source: "Original sources",
    job: "Check the evidence",
    detail: "Orbio matches each quote to the original text and checks the main claim against other sources. If they contradict it, Orbio doesn't write about it.",
  },
  {
    icon: SquarePen,
    source: "X and LinkedIn",
    job: "Create the content",
    detail: "Orbio writes as many posts as you ask for, each from a different angle, in the tone you pick for each network. Every post is checked before you see it, and any that falls short is written again.",
  },
];

const RUN_STATS: EngineStat[] = [
  { value: "65", label: "Conversations found" },
  { value: "12/12", label: "Quotes verified" },
  { value: "4", label: "Buyer problems found" },
  { value: "9:38", label: "Minutes, start to finish" },
];

const FORMAT_ITEMS: FormatItem[] = [
  { name: "X and LinkedIn posts", line: "1 to 10 per run, in the tone you pick, editable, with a tracked link." },
  { name: "Images", line: "Quote, proof, problem and fix, or comment layouts, in 4 styles and 3 sizes." },
  { name: "Carousel", line: "Story, voices or breakdown slides, with a PDF for LinkedIn." },
  { name: "Video", line: "A quick slideshow today. Bring your own video agent soon." },
  { name: "Scheduling", line: "Send to your own Postiz or try the demo. An agent can fill your calendar." },
];

const FAQ = [
  [
    "Where does Orbio find conversations?",
    "Orbio searches X, Reddit, Hacker News, Indie Hackers, Product Hunt, Stack Overflow, Quora, GitHub issues and discussions, and reviews on G2, Capterra and TrustRadius. You choose which of these a run uses, and you can add your own forums, communities, repos or pages. It looks for the words people use when they describe a problem or ask for help.",
  ],
  [
    "Is Orbio only about user stories?",
    "No. Orbio is a content engine. Buyer problems and stories are where it starts: they show the real intent around the problem your product solves. From them it writes pain points, how-tos, insights, before and after posts and more, in the tone you choose.",
  ],
  [
    "How does Orbio keep quality up?",
    "Every post is checked for relevance, accuracy against your product facts, specificity, tone and fit for the network before you see it. A post that falls short is written again, so the posts you get are the ones worth publishing.",
  ],
  [
    "How does Orbio check quotes and product facts?",
    "A quote has to match the original conversation word for word. For each product fact, Orbio looks for a matching passage on your site or in your docs. It drops anything it can’t match.",
  ],
  [
    "What if there’s too little evidence?",
    "At least two people have to describe the same problem before Orbio writes about it. If no problem meets that threshold, the run ends with a summary of what Orbio found.",
  ],
  [
    "Does it post for me?",
    "Save a draft or schedule a post for X or LinkedIn with your chosen media. The Postiz demo simulates publishing without sending anything to a live account.",
  ],
  [
    "How long does a run take?",
    "A Quick run takes about 3 to 5 minutes, Standard 6 to 9 minutes and Deep 9 to 15 minutes. You can watch its progress and leave the page while it works.",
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

function HomeEngine({ sampleHref }: { sampleHref?: string }) {
  return (
    <Engine
      eyebrow="The engine"
      headlineA="How a conversation"
      headlineB="becomes a post."
      body="Tell Orbio which feature to write about and who it’s for. It uses your site for product facts and public conversations for examples of the problem."
      steps={STEPS}
      inputLabel="Your product URL"
      outputLabel="Posts ready for review"
      runLabel="Results from one Standard run"
      runHref={sampleHref}
      stats={RUN_STATS}
    />
  );
}

async function LiveHomeEngine() {
  await connection();
  const hasSample = await runExists(SAMPLE_RUN);
  return <HomeEngine sampleHref={hasSample ? `/runs/${SAMPLE_RUN}` : undefined} />;
}

export default function Home() {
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
              <span>How Orbio works</span>
              <ArrowRight className="size-3 shrink-0 text-white/60" />
            </a>
            <h1 className="mx-auto mt-6 w-fit text-[min(10.6vw,84px)] leading-[0.98] font-semibold tracking-[-0.045em]">
              AI content engine
              <span className="sr-only"> for your startup, SaaS or enterprise</span>
              <span aria-hidden="true" className="flex whitespace-nowrap text-muted-foreground/55 [contain:inline-size]">
                for your&nbsp;
                <span className="grid shrink-0 justify-items-start">
                  {["Startup", "SAAS", "Enterprise"].map((word) => (
                    <span key={word} className="audience-word">{word}</span>
                  ))}
                </span>
              </span>
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-lg text-balance text-muted-foreground">
              <span className="font-medium text-foreground sm:block">Orbio finds people describing the problem your product solves.</span>{" "}
              It turns what they say into posts, images and carousels for X and LinkedIn, in your tone.
            </p>
            <div className="mt-8">
              <Link href="/research/new" className={PRIMARY}>
                Start a run <ArrowRight className="size-4" />
              </Link>
            </div>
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
        <Suspense fallback={<HomeEngine />}>
          <LiveHomeEngine />
        </Suspense>

        {/* Research */}
        <section id="research" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24 text-center sm:px-8 sm:py-32">
          <Eyebrow>Research</Eyebrow>
          <TwoTone a="What do buyers ask" b="before they find you?" className="mt-3" />
          <p className="mx-auto mt-5 max-w-2xl text-lg text-pretty text-muted-foreground">
            Orbio searches for complaints, workarounds, questions and frustrations with other products. A Deep run uses phrases from those conversations
            for a second round of searches.
          </p>
          <div className="mt-12 text-left">
            <QueryPlan />
          </div>
        </section>

        {/* Checks */}
        <section id="checks" className="scroll-mt-20 border-y bg-muted/40">
          <div className="mx-auto max-w-6xl px-5 py-24 text-center sm:px-8 sm:py-32">
            <Eyebrow>Checks</Eyebrow>
            <TwoTone a="See the sources" b="behind each post." className="mt-3" />
            <p className="mx-auto mt-5 max-w-2xl text-lg text-pretty text-muted-foreground">
              Orbio checks quotes against public conversations and product facts against your own pages. At least two people have to describe the same
              problem before Orbio writes about it.
            </p>
            <div className="mt-12 text-left">
              <Compare />
            </div>
          </div>
        </section>

        {/* Quote */}
        <section aria-label="A quote from the sample run" className="mx-auto max-w-4xl px-5 py-24 text-center sm:px-8 sm:py-32">
          <p className="text-sm text-muted-foreground">A verified quote from the sample run</p>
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
            <span className="text-muted-foreground"> · quoted in a post, image and video</span>
          </p>
        </section>

        {/* Formats */}
        <section id="formats" className="mx-auto max-w-6xl scroll-mt-20 px-5 pb-24 sm:px-8 sm:pb-32">
          <div className="text-center">
            <Eyebrow>Formats</Eyebrow>
            <TwoTone a="Every format, one run." b="Made from checked quotes." className="mt-3" />
            <p className="mx-auto mt-5 max-w-2xl text-lg text-pretty text-muted-foreground">
              Every post comes for X and LinkedIn. From the same checked quotes, Orbio makes quote and proof images and a carousel. No stock photos and no AI
              generated pictures.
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
            <h2 className="relative mt-6 text-4xl font-semibold tracking-[-0.035em] text-balance sm:text-5xl">Start with one feature.</h2>
            <p className="relative mx-auto mt-3 max-w-lg text-pretty text-brand-foreground/80">
              Share your website and tell Orbio who the feature helps. See how people describe the problem in their own words.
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
              Orbio turns public conversations into posts for X and LinkedIn.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-x-12 gap-y-2 text-muted-foreground">
            <Link href="/dashboard" className="hover:text-foreground">Dashboard</Link>
            <a href="#engine" className="hover:text-foreground">Engine</a>
            <Link href="/research/new" className="hover:text-foreground">New research</Link>
            <a href="#formats" className="hover:text-foreground">Formats</a>
            <Link href="/planner" className="hover:text-foreground">Planner</Link>
            <a href="#faq" className="hover:text-foreground">FAQ</a>
          </div>
          <p className="text-xs text-muted-foreground md:col-span-2">
            Web research by Olostep. Writing by Qwen, with DeepSeek as backup. Scheduling in the Postiz demo. Built for the Agents at Work hackathon.
          </p>
        </div>
      </footer>
    </div>
  );
}
