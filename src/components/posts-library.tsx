"use client";

import Link from "next/link";
import { useState } from "react";
import { FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { NetToggle, PostPreview, type Net, type PostItem } from "./post-preview";
import { EmptyState } from "./run/bits";

export function PostsLibrary({ items }: { items: PostItem[] }) {
  const [net, setNet] = useState<Net>("x");
  const [status, setStatus] = useState<"ready" | "held">("ready");
  const held = items.filter((i) => i.rejected).length;
  const shown = items.filter((i) => (status === "held" ? !!i.rejected : !i.rejected));

  if (!items.length)
    return (
      <EmptyState
        icon={<FileText />}
        title="No posts yet"
        action={
          <Button asChild>
            <Link href="/research/new">New research</Link>
          </Button>
        }
      >
        Posts appear here when a run finds a problem at least 2 people raised.
      </EmptyState>
    );

  return (
    <div className="grid grid-cols-1 gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <NetToggle value={net} onChange={setNet} />
        {held > 0 && (
          <div className="flex gap-1">
            <Button size="sm" variant={status === "ready" ? "secondary" : "ghost"} onClick={() => setStatus("ready")}>
              Ready <span className="font-mono text-xs text-muted-foreground">{items.length - held}</span>
            </Button>
            <Button size="sm" variant={status === "held" ? "secondary" : "ghost"} onClick={() => setStatus("held")}>
              Held back <span className="font-mono text-xs text-muted-foreground">{held}</span>
            </Button>
          </div>
        )}
      </div>
      {shown.length ? (
        <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-2 2xl:grid-cols-3">
          {shown.map((i) => (
            <PostPreview key={i.key} item={i} net={net} />
          ))}
        </div>
      ) : (
        <EmptyState title="Nothing here">No posts match this filter.</EmptyState>
      )}
    </div>
  );
}
