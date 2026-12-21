"use client";

import { useState } from "react";
import { Check, CalendarDays, ExternalLink, LayoutDashboard, ListChecks, ShieldCheck, X as XIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { OrbioMark, Wordmark } from "@/components/brand";
import { BrandIcon, PlatformIcon } from "@/components/platform-icon";
import type { Platform } from "@/lib/types";

// Everything on these screens comes from one real Standard run on Olostep's Answers API (run d2716580, 12 Dec 2026).
// Quotes are copied exactly as written in their sources.
const Q1 = {
  text: "Building an agent that needs live web data, the fetch part keeps killing it",
  platform: "reddit",
  where: "r/aiagents",
} as const;
const Q2 = {
  text: "So far I\u2019ve been using the DuckDuckGo API, but the results seem a bit limited for more complex queries.",
  platform: "reddit",
  where: "r/AI_Agents",
} as const;
const Q3 = {
  text: "Using Requests and lxml, I was able to scrape about 100-150 pages before getting banned by IP address.",
  platform: "stackoverflow",
  where: "Stack Overflow",
} as const;
// The one quote in that run that was not found word for word in its source.
const DROPPED =
  "I've written some simple code to do the job, and it returns successfully (status = 200), but the content of the request is just an error message 'We're sorry for any inconvenience, but the site is currently unavailable.'";

const TABS = [
  {
    id: "research",
    label: "Research",
    caption: "Pick the sources, how many posts and the tone for each network.",
  },
  {
    id: "posts",
    label: "Content",
    caption: "X and LinkedIn posts, each quality checked, with images, carousels and video.",
  },
  {
    id: "stories",
    label: "Buyer intent",
    caption: "The problems behind every post, raised by 2 or more people.",
  },
  {
    id: "checks",
    label: "Checks",
    caption: "Quotes that don't match their source are dropped.",
  },
] as const;

type Tab = (typeof TABS)[number]["id"];

export function Showcase() {
  const [tab, setTab] = useState<Tab>("research");
  const caption = TABS.find((t) => t.id === tab)!.caption;
  return (
    <div className="mx-auto max-w-6xl px-5 sm:px-8">
      <div role="tablist" aria-label="Product tour" className="mx-auto flex w-fit flex-wrap justify-center gap-1 rounded-full border bg-muted/60 p-1">
        {TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={cn(
              "rounded-full px-4 py-1.5 text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
              tab === t.id ? "bg-background font-medium text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="relative mt-8 overflow-hidden rounded-[28px] bg-brand p-3 shadow-[0_30px_80px_-30px_rgba(37,99,235,0.55)] sm:p-6 lg:p-10">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle,rgba(255,255,255,0.28)_1.4px,transparent_1.9px)] [background-size:16px_16px] [mask-image:radial-gradient(ellipse_at_center,transparent_35%,black_85%)]"
        />
        <div className="relative overflow-hidden rounded-2xl border border-white/20 bg-background shadow-2xl">
          <div className="flex items-center gap-2 border-b bg-muted/50 px-4 py-2.5">
            <span className="flex gap-1.5" aria-hidden>
              <span className="size-2.5 rounded-full bg-border" />
              <span className="size-2.5 rounded-full bg-border" />
              <span className="size-2.5 rounded-full bg-border" />
            </span>
            <span className="mx-auto rounded-md bg-background px-3 py-0.5 font-mono text-[11px] text-muted-foreground">orbio.waqar.live/runs/d2716580</span>
          </div>
          <div className="grid min-h-[420px] grid-cols-1 md:grid-cols-[188px_minmax(0,1fr)]">
            <aside className="hidden border-r bg-sidebar p-3 md:block" aria-hidden>
              <div className="flex items-center gap-2 px-1.5 py-1">
                <OrbioMark className="size-6" />
                <Wordmark className="text-base" />
              </div>
              <ul className="mt-4 grid gap-0.5 text-[13px]">
                {[
                  [LayoutDashboard, "Overview", false],
                  [CalendarDays, "Planner", false],
                  [ListChecks, "Research runs", true],
                ].map(([Icon, l, on]) => {
                  const I = Icon as typeof LayoutDashboard;
                  return (
                    <li
                      key={l as string}
                      className={cn(
                        "flex items-center gap-2 rounded-md px-2 py-1.5",
                        on ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "text-muted-foreground",
                      )}
                    >
                      <I className="size-3.5" /> {l as string}
                    </li>
                  );
                })}
              </ul>
            </aside>
            <div key={tab} className="min-w-0 animate-fade-up p-4 sm:p-7">
              {tab === "research" && <ResearchScreen />}
              {tab === "stories" && <StoriesScreen />}
              {tab === "posts" && <PostsScreen />}
              {tab === "checks" && <ChecksScreen />}
            </div>
          </div>
        </div>
        <p className="relative mx-auto mt-5 w-fit rounded-full bg-background px-4 py-1.5 text-sm font-medium shadow-lg">
          <span className="mr-2 inline-block size-1.5 rounded-full bg-brand align-middle" />
          {caption}
        </p>
      </div>
    </div>
  );
}

function ScreenHead({ title, meta }: { title: string; meta: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h3 className="text-lg font-semibold tracking-tight">{title}</h3>
      <span className="text-xs text-muted-foreground">{meta}</span>
    </div>
  );
}

const PHASE_LABEL = ["Understanding your product", "Listening to your market", "Finding what matters", "Creating your content"]; // PHASES in lib/types

function ResearchScreen() {
  return (
    <div className="grid gap-5">
      <ScreenHead title="Web search for AI agents" meta="Running · 1m 12s" />
      <div className="overflow-hidden rounded-xl border">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <span className="flex items-center gap-2 text-sm font-medium">
              <span className="size-2 animate-dot rounded-full bg-brand" /> Listening to your market
            </span>
            <span className="mt-0.5 block truncate text-xs text-muted-foreground">Finding where your buyers talk about this problem</span>
          </div>
          <span className="font-data text-lg leading-none font-black text-brand">38%</span>
        </div>
        <div className="grid gap-2.5 border-t bg-muted/30 px-4 py-3">
          <div className="grid grid-cols-4">
            {PHASE_LABEL.map((l, i) => {
              const lit = [24, 13, 0, 0][i];
              return (
                <div key={l} className="grid content-start gap-2">
                  <div className="flex items-center" aria-hidden>
                    <div className="grid w-fit shrink-0 grid-cols-8 gap-[2px] sm:gap-[3px]">
                      {Array.from({ length: 24 }, (_, d) => {
                        const order = (d % 8) * 3 + Math.floor(d / 8);
                        const on = order < lit;
                        const pulse = i === 1 && !on && order < lit + 4;
                        return (
                          <span
                            key={d}
                            className={cn("size-[4px] rounded-full sm:size-[5px]", on ? "bg-brand" : pulse ? "animate-dot bg-brand" : "bg-border")}
                            style={
                              pulse
                                ? {
                                    animationDelay: `${(d % 8) * 110 + Math.floor(d / 8) * 70}ms`,
                                  }
                                : undefined
                            }
                          />
                        );
                      })}
                    </div>
                    {i < 3 && <span className={cn("mx-1.5 h-0.5 min-w-1.5 flex-1 rounded-full sm:mx-2", i === 0 ? "bg-brand" : "bg-border")} />}
                  </div>
                  <span
                    className={cn(
                      "pr-1.5 text-[10px] leading-tight sm:text-[11px]",
                      i === 1 ? "font-medium text-foreground" : i < 1 ? "text-muted-foreground" : "text-muted-foreground/60",
                    )}
                  >
                    {l}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <dl className="grid gap-px overflow-hidden rounded-xl border bg-border text-sm sm:grid-cols-3">
        <div className="grid gap-1.5 bg-background p-3">
          <dt className="text-xs text-muted-foreground">Sources</dt>
          <dd className="flex items-center gap-1.5">
            {(["reddit", "x", "hn", "github", "stackoverflow", "reviews"] as Platform[]).map((p) => (
              <PlatformIcon key={p} platform={p} className="size-3.5" />
            ))}
            <span className="text-xs text-muted-foreground">+ your forum</span>
          </dd>
        </div>
        <div className="grid gap-1.5 bg-background p-3">
          <dt className="text-xs text-muted-foreground">Posts</dt>
          <dd className="font-medium">5, each for X and LinkedIn</dd>
        </div>
        <div className="grid gap-1.5 bg-background p-3">
          <dt className="text-xs text-muted-foreground">Tone</dt>
          <dd className="flex flex-wrap gap-1.5 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5">
              <BrandIcon id="x" className="size-3" /> Twitter style
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5">
              <BrandIcon id="linkedin" className="size-3" /> Professional
            </span>
          </dd>
        </div>
      </dl>
    </div>
  );
}

function StoriesScreen() {
  return (
    <div className="grid gap-5">
      <ScreenHead title="Agent builders can't get reliable live web data" meta="5 people raised this · 2 posts" />
      <dl className="grid gap-x-6 gap-y-2.5 text-sm sm:grid-cols-[120px_minmax(0,1fr)]">
        <dt className="text-muted-foreground">Who</dt>
        <dd>A developer building an AI agent that requires real-time web information</dd>
        <dt className="text-muted-foreground">What broke</dt>
        <dd>Scraping was not a viable approach, DuckDuckGo API results were limited for complex queries, and the fetch part kept failing</dd>
        <dt className="text-muted-foreground">With Olostep</dt>
        <dd>The Answers API searches the web in natural language and returns AI-powered answers in JSON, with the sources used for each answer</dd>
      </dl>
      <ul className="grid gap-3">
        {[Q1, Q2].map((q) => (
          <li key={q.text} className="border-l-2 border-brand pl-3">
            <p className="text-sm leading-relaxed">&ldquo;{q.text}&rdquo;</p>
            <span className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground">
              <PlatformIcon platform={q.platform} className="size-3" /> {q.where} <ExternalLink className="size-3" />
            </span>
          </li>
        ))}
      </ul>
      <div className="flex items-center gap-2 rounded-lg bg-brand-soft px-3 py-2 text-sm text-brand-ink">
        <ShieldCheck className="size-4" /> Two sources support the main claim
      </div>
    </div>
  );
}

function PostsScreen() {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="grid content-start gap-2">
        <div className="flex items-center justify-between text-sm">
          <span className="inline-flex items-center gap-1.5 font-medium">
            <BrandIcon id="x" className="size-3.5" /> X
          </span>
          <span className="font-mono text-xs text-muted-foreground">232/280</span>
        </div>
        <p className="rounded-lg border p-4 text-sm leading-relaxed">
          The fetch step in agent projects keeps breaking. Our Answers API does natural-language web search, returns AI-powered JSON answers with sources, backed by live scraping
          and crawling. No scraping code needed.
        </p>
        <div className="flex gap-2">
          <span className="rounded-full border px-3 py-1 text-xs">Copy</span>
          <span className="rounded-full border px-3 py-1 text-xs">Edit</span>
          <span className="rounded-full bg-brand px-3 py-1 text-xs text-brand-foreground">Schedule on X</span>
        </div>
      </div>
      <div className="grid content-start gap-2">
        <span className="text-sm font-medium">Quote image</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/showcase/quote-16x9.png" alt="Quote image made by Orbio from a verified quote" className="aspect-[16/9] w-full rounded-lg border bg-white object-cover" />
      </div>
    </div>
  );
}

function ChecksScreen() {
  const rows = [
    { q: Q1.text, ok: true },
    { q: Q3.text, ok: true },
    { q: DROPPED, ok: false },
  ];
  return (
    <div className="grid gap-5">
      <ScreenHead title="Quote check" meta="14 of 15 quotes matched their source" />
      <ul className="grid gap-2.5">
        {rows.map((r) => (
          <li key={r.q} className={cn("flex gap-3 rounded-lg border p-3", !r.ok && "bg-muted/40")}>
            <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full", r.ok ? "bg-brand-soft text-brand" : "bg-destructive/10 text-destructive")}>
              {r.ok ? <Check className="size-3" /> : <XIcon className="size-3" />}
            </span>
            <div className="min-w-0">
              <p className={cn("text-sm leading-relaxed", !r.ok && "line-clamp-2 text-muted-foreground line-through")}>&ldquo;{r.q}&rdquo;</p>
              <span className={cn("text-xs", r.ok ? "text-muted-foreground" : "text-destructive")}>
                {r.ok ? "Found word for word in the source" : "Not found word for word in the source. Dropped."}
              </span>
            </div>
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-3 gap-2 text-center">
        {[
          ["14/15", "quotes kept"],
          ["3/4", "problems used"],
          ["3/3", "claims supported"],
        ].map(([v, l]) => (
          <div key={l} className="rounded-lg border py-3">
            <div className="font-data text-xl leading-none font-black text-brand">{v}</div>
            <div className="mt-1 text-[11px] text-muted-foreground">{l}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
