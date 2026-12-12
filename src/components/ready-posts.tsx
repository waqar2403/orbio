"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { formatDate, plural } from "@/lib/format";
import type { PostGroup } from "@/lib/posts";
import type { Net } from "@/lib/types";
import { cn } from "@/lib/utils";
import { NetToggle, PostGrid } from "./post-preview";

export function ReadyPosts({ groups }: { groups: PostGroup[] }) {
  const [selected, setSelected] = useState<string>();
  const [net, setNet] = useState<Net>("x");
  const current = groups.find((g) => g.id === selected) ?? groups[0];
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <ResearchSelector groups={groups} value={current.id} onChange={setSelected} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <NetToggle value={net} onChange={setNet} />
        <Link href={`/runs/${current.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
          Open research <ArrowUpRight className="size-3.5" />
        </Link>
      </div>
      <PostGrid items={current.items} net={net} />
    </div>
  );
}

type SelectorProps = {
  groups: PostGroup[];
  value: string;
  onChange: (id: string) => void;
  includeAll?: boolean;
};

export function ResearchSelector({ groups, value, onChange, includeAll }: SelectorProps) {
  const choices = groups.map(({ id, product, feature, createdAt, items }) => ({ id, product, feature, createdAt, count: items.length }));
  if (includeAll && groups.length > 1) {
    const count = choices.reduce((sum, group) => sum + group.count, 0);
    choices.unshift({ id: "all", product: "All research", feature: "Show every run", createdAt: 0, count });
  }
  const selector = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const strip = selector.current;
    if (!strip) return;
    const revealSelection = () => {
      const active = strip.querySelector<HTMLButtonElement>('[aria-pressed="true"]');
      if (!active) return;
      const offset = active.offsetLeft - strip.scrollLeft;
      if (offset < 0 || offset + active.offsetWidth > strip.clientWidth) {
        strip.scrollLeft = active.offsetLeft - (strip.clientWidth - active.offsetWidth) / 2;
      }
    };
    const observer = new ResizeObserver(revealSelection);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [value]);

  return (
    <div ref={selector} role="group" aria-label="Choose research" className="relative flex gap-2 overflow-x-auto pb-1">
      {choices.map((group) => (
        <button
          key={group.id}
          type="button"
          aria-pressed={value === group.id}
          onClick={() => onChange(group.id)}
          title={group.feature}
          className={cn(
            "min-w-44 max-w-60 sm:max-w-72 shrink-0 cursor-pointer rounded-xl border px-4 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand",
            value === group.id ? "border-brand/45 bg-brand-soft text-brand-ink" : "bg-card hover:bg-muted/50",
          )}
        >
          <span className="block truncate text-sm font-semibold">{group.product}</span>
          <span className={cn("mt-0.5 block text-xs tabular-nums", value === group.id ? "text-brand-ink/80" : "text-muted-foreground")}>
            {group.id === "all" ? plural(groups.length, "run") : <span suppressHydrationWarning>{formatDate(group.createdAt)}</span>} · {plural(group.count, "post")}
          </span>
        </button>
      ))}
    </div>
  );
}
