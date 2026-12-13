"use client";

import Link from "next/link";
import { Suspense, use, useState } from "react";
import { Copy, Pencil } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ProductLogo } from "./product-logo";
import { Button } from "@/components/ui/button";
import { BrandIcon, PlatformStack } from "@/components/platform-icon";
import { cn } from "@/lib/utils";
import { mediaPreview, postHref, X_LIMIT, xLength } from "@/lib/format";
import type { PostProfile } from "@/lib/post-profiles";
import type { DemoDelivery, Net } from "@/lib/types";
import type { PostItem } from "@/lib/posts";
import { PostizMenu } from "./postiz-menu";
import { copy } from "./run/bits";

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

type AuthorProps = { item: PostItem; net: Net };

function Author({ item, net, profile }: AuthorProps & { profile?: PostProfile }) {
  const placeholder = net === "x" ? `@${item.domain.split(".")[0]}` : item.domain;
  const identity = (
    <>
      {profile?.picture ? (
        <Avatar key={net} className="size-9 after:hidden">
          <AvatarImage src={profile.picture} alt="" referrerPolicy="no-referrer" />
          <AvatarFallback className="bg-brand-soft text-sm font-semibold text-brand-ink">{item.product.charAt(0).toUpperCase()}</AvatarFallback>
        </Avatar>
      ) : (
        <ProductLogo domain={item.domain} name={item.product} className="rounded-full" />
      )}
      <span className="min-w-0 leading-tight">
        <span className="block truncate text-sm font-semibold">{profile?.name ?? item.product}</span>
        <span className="block truncate text-xs text-muted-foreground">{profile?.username ? `@${profile.username}` : placeholder}</span>
      </span>
    </>
  );
  const classes = "flex min-w-0 items-center gap-2.5";
  return profile?.url ? (
    <a href={profile.url} target="_blank" rel="noreferrer" className={`${classes} hover:underline`}>
      {identity}
    </a>
  ) : (
    <div className={classes}>{identity}</div>
  );
}

function ProfileAuthor({ item, net }: AuthorProps) {
  const profiles = use(item.profiles);
  return <Author item={item} net={net} profile={profiles[net]} />;
}

export function PostGrid({ items, net }: { items: PostItem[]; net: Net }) {
  return (
    <div className={cn("grid grid-cols-1 gap-5", items.length > 1 && "md:grid-cols-2", items.length === 3 && "2xl:grid-cols-3")}>
      {items.map((item) => <PostPreview key={item.key} item={item} net={net} wide={items.length === 1} />)}
    </div>
  );
}

function PostPreview({ item, net, wide }: { item: PostItem; net: Net; wide: boolean }) {
  const href = postHref(item.runId, item.postId, net);
  const text = item[net];
  return (
    <article className="flex min-w-0 flex-col rounded-xl border bg-card">
      <div className="flex items-center justify-between gap-3 border-b px-4 py-2.5 text-xs text-muted-foreground">
        <Link href={href} className="min-w-0 truncate hover:text-foreground">
          {item.storyTitle}
        </Link>
        <span className="inline-flex shrink-0 items-center gap-1.5" title={`${item.people} people raised this`}>
          <PlatformStack platforms={item.sources} />
          {item.people}
        </span>
      </div>

      <PostBody item={item} net={net} wide={wide} />
      <div className="flex flex-wrap items-center gap-2 border-t px-4 py-3">
        <Button size="sm" variant="outline" onClick={() => copy(`${text}\n\n${item.link}`, net === "x" ? "X post" : "LinkedIn post")}>
          <Copy /> Copy
        </Button>
        <Button size="sm" variant="ghost" asChild>
          <Link href={href}><Pencil /> Edit</Link>
        </Button>
        <span className="ml-auto hidden font-mono text-xs tabular-nums text-muted-foreground sm:inline">
          {net === "x" ? `${xLength(item.x)}/${X_LIMIT}` : `${text.trim().split(/\s+/).length} words`}
        </span>
        <div className="ml-auto sm:ml-1">
          <PostizMenu key={net} net={net} runId={item.runId} postId={item.postId} entry={item.deliveries[net]} media={item.media} />
        </div>
      </div>
    </article>
  );
}

// Calendar details show the saved text and attachment even after a later edit.
export function PostBody({ item, net, wide, entry }: AuthorProps & { wide?: boolean; entry?: DemoDelivery }) {
  const [expanded, setExpanded] = useState(false);
  const media = entry?.media ?? item.media;
  const card = mediaPreview(item.runId, item.postId, media);
  const saved = entry?.content.lastIndexOf("\n\n") ?? -1;
  const text = entry && saved >= 0 ? entry.content.slice(0, saved) : item[net];
  const link = entry && saved >= 0 ? entry.content.slice(saved + 2) : item.link;
  const long = net === "linkedin" && text.length > 420;
  return (
    <div className={cn("grid flex-1 grid-cols-1 content-between gap-3 p-4", wide && "lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)] lg:items-center lg:gap-6 lg:p-5")}>
      <div className="grid min-w-0 grid-cols-1 gap-3">
        <div className="flex items-center gap-2.5">
          <Suspense fallback={<Author item={item} net={net} />}>
            <ProfileAuthor item={item} net={net} />
          </Suspense>
          <BrandIcon id={net} className="ml-auto size-4" title={net === "x" ? "X post" : "LinkedIn post"} />
        </div>

        <p className={cn("text-[15px] leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]", long && !expanded && "line-clamp-6")}>{text}</p>
        {long && (
          <button type="button" onClick={() => setExpanded(!expanded)} className="-mt-1 justify-self-start text-left text-sm font-medium text-muted-foreground hover:text-foreground">
            {expanded ? "Show less" : "…see more"}
          </button>
        )}
        <span className="truncate font-mono text-xs text-brand">{link.replace(/^https?:\/\/(www\.)?/, "")}</span>
      </div>
      {media?.kind === "video" ? (
        <video src={card} preload="metadata" controls className="aspect-[16/9] w-full rounded-xl border bg-muted" />
      ) : (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={card} alt={`Image card: ${item.headline}`} loading="lazy" className="aspect-[16/9] w-full rounded-xl border bg-muted object-contain" />
      )}
    </div>
  );
}
