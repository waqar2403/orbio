"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowUpRight, Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BrandIcon, PlatformStack } from "@/components/platform-icon";
import { cn } from "@/lib/utils";
import { X_LIMIT, xLength } from "@/lib/format";
import type { Platform } from "@/lib/types";
import { copy } from "./run/bits";

export type PostItem = {
  key: string;
  runId: string;
  product: string;
  domain: string;
  storyTitle: string;
  people: number;
  sources: Platform[];
  x: string;
  linkedin: string;
  link: string;
  card: string;
  headline: string;
  rejected?: string;
  sent: boolean;
  createdAt: number;
};

export type Net = "x" | "linkedin";

export function NetToggle({ value, onChange }: { value: Net; onChange: (n: Net) => void }) {
  return (
    <div role="tablist" aria-label="Network" className="inline-flex w-fit justify-self-start rounded-full border bg-muted/60 p-0.5">
      {(["x", "linkedin"] as const).map((k) => (
        <button
          key={k}
          role="tab"
          aria-selected={value === k}
          onClick={() => onChange(k)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-sm transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
            value === k ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <BrandIcon id={k} className="size-3.5" />
          {k === "x" ? "X" : "LinkedIn"}
        </button>
      ))}
    </div>
  );
}

// A post shown the way it will look in the feed, with its proof and one action.
export function PostPreview({ item, net }: { item: PostItem; net: Net }) {
  const [expanded, setExpanded] = useState(false);
  const text = net === "x" ? item.x : item.linkedin;
  const long = net === "linkedin" && text.length > 420;
  return (
    <article className={cn("flex min-w-0 flex-col rounded-2xl border bg-card", item.rejected && "opacity-80")}>
      <div className="flex items-center justify-between gap-3 border-b px-4 py-2.5 text-xs text-muted-foreground">
        <Link href={`/runs/${item.runId}`} className="min-w-0 truncate hover:text-foreground">
          {item.storyTitle}
        </Link>
        <span className="inline-flex shrink-0 items-center gap-1.5" title={`${item.people} people raised this`}>
          <PlatformStack platforms={item.sources} />
          {item.people}
        </span>
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft text-sm font-semibold text-brand-ink">
            {item.product.charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0 leading-tight">
            <div className="truncate text-sm font-semibold">{item.product}</div>
            <div className="truncate text-xs text-muted-foreground">{net === "x" ? `@${item.domain.split(".")[0]}` : item.domain}</div>
          </div>
          <BrandIcon id={net} className="ml-auto size-4" title={net === "x" ? "X post" : "LinkedIn post"} />
        </div>

        <p className={cn("text-[15px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]", long && !expanded && "line-clamp-6")}>{text}</p>
        {long && (
          <button type="button" onClick={() => setExpanded(!expanded)} className="-mt-1 justify-self-start text-left text-sm font-medium text-muted-foreground hover:text-foreground">
            {expanded ? "Show less" : "…see more"}
          </button>
        )}
        <span className="truncate font-mono text-xs text-brand">{item.link.replace(/^https?:\/\/(www\.)?/, "")}</span>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.card} alt={`Image card: ${item.headline}`} loading="lazy" className="aspect-[16/9] w-full rounded-xl border bg-muted object-cover" />
      </div>

      <div className="flex flex-wrap items-center gap-2 border-t px-4 py-3">
        {item.rejected ? (
          <span className="text-xs text-warn">Held back: {item.rejected}</span>
        ) : (
          <>
            <Button size="sm" variant="outline" onClick={() => copy(`${text}\n\n${item.link}`, net === "x" ? "X post" : "LinkedIn post")}>
              <Copy /> Copy
            </Button>
            <Button size="sm" variant="ghost" asChild>
              <Link href={`/runs/${item.runId}`}>
                Edit or send <ArrowUpRight />
              </Link>
            </Button>
          </>
        )}
        <span className="ml-auto font-mono text-xs tabular-nums text-muted-foreground">
          {item.sent ? "In Postiz" : net === "x" ? `${xLength(item.x)}/${X_LIMIT}` : `${text.trim().split(/\s+/).length} words`}
        </span>
      </div>
    </article>
  );
}
