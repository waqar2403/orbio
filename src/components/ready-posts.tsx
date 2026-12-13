"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import { formatDate, plural } from "@/lib/format";
import type { PostGroup } from "@/lib/posts";
import type { Net } from "@/lib/types";
import { cn } from "@/lib/utils";
import { NetToggle, PostGrid } from "./post-preview";
import { PlatformStack } from "./platform-icon";
import { ProductLogo } from "./product-logo";

export function ReadyPosts({ groups }: { groups: PostGroup[] }) {
  const [selected, setSelected] = useState<string>();
  const [net, setNet] = useState<Net>("x");
  const current = groups.find((g) => g.id === selected) ?? groups[0];
  const items = current.items.filter((i) => i.nets.includes(net));
  return (
    <div className="grid min-w-0 grid-cols-1 gap-4">
      <ResearchSelector groups={groups} value={current.id} onChange={setSelected} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <NetToggle value={net} onChange={setNet} />
        <Link href={`/runs/${current.id}`} className="inline-flex items-center gap-1 text-sm font-medium text-brand hover:underline">
          Open research <ArrowUpRight className="size-3.5" />
        </Link>
      </div>
      {items.length ? (
        <PostGrid items={items} net={net} />
      ) : (
        <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">This research has no {net === "x" ? "X" : "LinkedIn"} posts.</p>
      )}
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
  const choices = groups.map(({ id, product, domain, feature, createdAt, conversations, platforms, items }) => ({
    id,
    product,
    domain,
    feature,
    createdAt,
    conversations,
    platforms,
    count: items.length,
  }));
  if (includeAll && groups.length > 1) {
    const count = choices.reduce((sum, group) => sum + group.count, 0);
    choices.unshift({ id: "all", product: "All research", domain: "", feature: "Every post from every run", createdAt: 0, conversations: 0, platforms: [], count });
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
    <div ref={selector} role="group" aria-label="Choose research" className="relative flex snap-x gap-3 overflow-x-auto pb-1">
      {choices.map((group) => {
        const on = value === group.id;
        return (
          <button
            key={group.id}
            type="button"
            aria-pressed={on}
            onClick={() => onChange(group.id)}
            title={group.feature}
            className={cn(
              "grid w-64 shrink-0 cursor-pointer snap-start grid-cols-1 grid-rows-[auto_1fr_auto] gap-3 rounded-xl border p-4 text-left transition-[border-color,background-color,box-shadow] duration-150 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand sm:w-72",
              on ? "border-brand bg-brand-soft/60 shadow-[0_0_0_3px_rgba(37,99,235,0.12)]" : "bg-card hover:border-foreground/20",
            )}
          >
            <span className="flex min-w-0 items-center gap-3">
              {group.id === "all" ? (
                <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-lg border bg-white font-data text-sm font-black text-brand">
                  {groups.length}
                </span>
              ) : (
                <ProductLogo domain={group.domain} name={group.product} />
              )}
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold">{group.product}</span>
                <span className="block text-xs text-muted-foreground tabular-nums" suppressHydrationWarning>
                  {group.id === "all" ? plural(groups.length, "run") : formatDate(group.createdAt)}
                </span>
              </span>
              <span className="grid shrink-0 justify-items-end leading-none">
                <span className={cn("font-data text-xl font-black tabular-nums", on ? "text-brand" : "text-foreground")}>{group.count}</span>
                <span className="mt-1 text-[11px] text-muted-foreground">{group.count === 1 ? "post" : "posts"}</span>
              </span>
            </span>
            <span className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">{group.feature}</span>
            {group.conversations > 0 && (
              <span className="flex items-center gap-2 border-t pt-3 text-xs text-muted-foreground tabular-nums">
                <PlatformStack platforms={group.platforms} max={5} />
                <span className="whitespace-nowrap">{plural(group.conversations, "conversation")}</span>
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
