"use client";

import { useState } from "react";
import { AlertTriangle, Check, Search, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { PlatformIcon } from "@/components/platform-icon";
import type { Platform } from "@/lib/types";

const LABEL_TO_ID: Record<string, Platform> = { Reddit: "reddit", X: "x", "Hacker News": "hn", "Stack Overflow": "stackoverflow", "Indie Hackers": "indiehackers", "Product Hunt": "producthunt" };

export function Compare() {
  const [side, setSide] = useState<"generic" | "orbio">("generic");
  return (
    <div className="mx-auto max-w-3xl">
      <div role="tablist" className="mx-auto flex w-fit gap-1 rounded-full border bg-muted/60 p-1">
        {(
          [
            ["generic", "A generic AI writer"],
            ["orbio", "Orbio"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={side === id}
            onClick={() => setSide(id)}
            className={cn(
              "rounded-full px-5 py-2 text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
              side === id ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {label}
          </button>
        ))}
      </div>
      <div key={side} className="mt-8 animate-fade-up overflow-hidden rounded-2xl border bg-background shadow-[0_20px_60px_-30px_rgba(3,7,18,0.25)]">
        <div className="flex items-center justify-between border-b px-5 py-3 text-sm">
          <span className="font-medium">LinkedIn post</span>
          {side === "generic" ? (
            <span className="inline-flex items-center gap-1.5 text-warn">
              <AlertTriangle className="size-4" /> 2 claims nobody can trace
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-brand">
              <ShieldCheck className="size-4" /> Every line has a source
            </span>
          )}
        </div>
        <div className="p-6 text-[15px] leading-relaxed">
          {side === "generic" ? (
            <>
              <p>
                🚀 Developers <mark className="rounded bg-warn/15 px-0.5 text-foreground">everywhere</mark> are struggling with search APIs.{" "}
                <mark className="rounded bg-warn/15 px-0.5 text-foreground">&ldquo;This changed everything for our team!&rdquo; says one CTO.</mark>
              </p>
              <p className="mt-4">Our revolutionary Answers API is the game-changer you&apos;ve been waiting for. Try it today! 🔥</p>
              <p className="mt-6 text-sm text-muted-foreground">Who said that? Which developers? There is no source, because none exists.</p>
            </>
          ) : (
            <>
              <p>
                A developer put it well:{" "}
                <mark className="rounded bg-brand-soft px-0.5 text-foreground">
                  &ldquo;If the necessary information is buried in the fourth paragraph of a document, the model may generate incorrect responses due to
                  incomplete snippets.&rdquo;
                </mark>
              </p>
              <p className="mt-4">
                Our Answers API reads and validates the pages it finds, and when it can&apos;t verify a field it returns{" "}
                <mark className="rounded bg-brand-soft px-0.5 font-mono text-[13px] text-foreground">NOT_FOUND</mark> instead of filling the gap.
              </p>
              <ul className="mt-6 grid gap-1.5 text-sm text-muted-foreground">
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand" /> Quote found word for word on r/AI_Agents
                </li>
                <li className="flex items-center gap-2">
                  <Check className="size-4 text-brand" /> NOT_FOUND quoted from docs.olostep.com
                </li>
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

const PLANS = {
  "A web search API": [
    ["Reddit", "which search API for a RAG app that needs internet access", 21],
    ["X", "\"web search api\" agent lang:en", 9],
    ["Hacker News", "search API for agents rate limits citations", 8],
    ["Stack Overflow", "LLM agent scrape page returns empty JavaScript", 5],
  ],
  "A Shopify app": [
    ["Reddit", "shopify abandoned cart emails not converting", 17],
    ["X", "\"abandoned cart\" shopify lang:en", 12],
    ["Indie Hackers", "recovering lost checkout revenue small store", 6],
    ["Product Hunt", "cart recovery app reviews", 4],
  ],
  "A dev tool": [
    ["Hacker News", "flaky CI tests slowing down deploys", 14],
    ["Reddit", "how do you deal with flaky tests in CI", 19],
    ["Stack Overflow", "test passes locally fails in github actions", 11],
    ["X", "\"flaky tests\" lang:en", 8],
  ],
} as const;

export function QueryPlan() {
  const keys = Object.keys(PLANS) as (keyof typeof PLANS)[];
  const [k, setK] = useState<keyof typeof PLANS>(keys[0]);
  return (
    <div className="mx-auto max-w-2xl">
      <div className="overflow-hidden rounded-2xl border bg-background shadow-[0_20px_60px_-30px_rgba(3,7,18,0.25)]">
        <div className="flex items-center gap-3 border-b px-5 py-4">
          <Search className="size-4 text-muted-foreground" />
          <span className="text-[15px]">
            Searches for <span className="font-medium">{k}</span>
          </span>
          <span className="ml-auto font-mono text-xs text-muted-foreground">example plan</span>
        </div>
        <ul key={k} className="divide-y">
          {PLANS[k].map(([p, q, n], i) => (
            <li key={q} className="flex animate-fade-up items-center gap-4 px-5 py-3.5" style={{ animationDelay: `${i * 50}ms` }}>
              <span className="inline-flex w-24 shrink-0 items-center gap-1.5 text-xs text-muted-foreground sm:w-32">
                <PlatformIcon platform={LABEL_TO_ID[p]} className="size-3.5" />
                {p}
              </span>
              <span className="min-w-0 flex-1 truncate font-mono text-[13px]">{q}</span>
              <span className="shrink-0 rounded-full bg-brand-soft px-2 py-0.5 font-mono text-[11px] text-brand-ink">{n} found</span>
            </li>
          ))}
        </ul>
        <div className="border-t bg-muted/40 px-5 py-3 text-xs text-muted-foreground">Searches name the problem, never your product.</div>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-center gap-2 text-sm">
        <span className="text-muted-foreground">Try:</span>
        {keys.map((key) => (
          <button
            key={key}
            onClick={() => setK(key)}
            className={cn(
              "rounded-full border px-3.5 py-1.5 transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
              k === key ? "border-foreground bg-foreground text-background" : "hover:bg-muted",
            )}
          >
            {key}
          </button>
        ))}
      </div>
    </div>
  );
}
