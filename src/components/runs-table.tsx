"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, STATUS_LABEL } from "@/lib/format";
import { EmptyState, StatusBadge } from "./run/bits";

import type { RunRow } from "@/lib/rows";

const FILTERS = ["all", "done", "running", "abstained", "failed"] as const;

export function RunsTable({ rows, compact }: { rows: RunRow[]; compact?: boolean }) {
  const router = useRouter();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [q, setQ] = useState("");
  const shown = rows.filter(
    (r) => (filter === "all" || r.status === filter) && (!q || `${r.name} ${r.feature} ${r.url}`.toLowerCase().includes(q.toLowerCase())),
  );

  if (!rows.length)
    return (
      <EmptyState
        title="No research yet"
        action={
          <Button asChild>
            <Link href="/research/new">Start your first research</Link>
          </Button>
        }
      >
        Add your product and who buys it. Orbio finds people describing the problem and writes posts from their words.
      </EmptyState>
    );

  return (
    <div className="grid gap-3">
      {!compact && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search runs" className="pl-8" aria-label="Search runs" />
          </div>
          <div className="flex flex-wrap gap-1">
            {FILTERS.map((f) => {
              const n = f === "all" ? rows.length : rows.filter((r) => r.status === f).length;
              if (f !== "all" && !n) return null;
              return (
                <Button key={f} size="sm" variant={filter === f ? "secondary" : "ghost"} onClick={() => setFilter(f)}>
                  {f === "all" ? "All" : STATUS_LABEL[f]}
                  <span className="font-mono text-xs tabular-nums text-muted-foreground">{n}</span>
                </Button>
              );
            })}
          </div>
        </div>
      )}
      <div className="overflow-hidden rounded-xl border">
        <Table>
          <TableHeader>
            <TableRow className="bg-muted/40 hover:bg-muted/40">
              <TableHead className="w-[45%] pl-4">Product</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="hidden text-right md:table-cell">Conversations</TableHead>
              <TableHead className="text-right">Stories</TableHead>
              <TableHead className="hidden text-right sm:table-cell">Posts</TableHead>
              {!compact && <TableHead className="hidden text-right lg:table-cell">Credits</TableHead>}
              <TableHead className="hidden pr-4 text-right md:table-cell">Started</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {shown.map((r) => (
              <TableRow key={r.id} className="cursor-pointer" onClick={() => router.push(`/runs/${r.id}`)}>
                <TableCell className="max-w-0 py-3 pl-4">
                  <div className="flex min-w-0 items-center gap-2">
                    <Link href={`/runs/${r.id}`} className="truncate font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
                      {r.name}
                    </Link>
                    {r.sample && <Badge variant="outline" className="shrink-0">Sample</Badge>}
                  </div>
                  <div className="truncate text-sm text-muted-foreground">{r.feature}</div>
                </TableCell>
                <TableCell>
                  <StatusBadge status={r.status} />
                </TableCell>
                <TableCell className="hidden text-right font-mono tabular-nums md:table-cell">{r.conversations}</TableCell>
                <TableCell className="text-right font-mono tabular-nums">{r.stories}</TableCell>
                <TableCell className="hidden text-right font-mono tabular-nums sm:table-cell">{r.posts}</TableCell>
                {!compact && <TableCell className="hidden text-right font-mono tabular-nums lg:table-cell">{r.credits}</TableCell>}
                <TableCell className="hidden pr-4 text-right text-sm whitespace-nowrap text-muted-foreground md:table-cell" suppressHydrationWarning>
                  {formatDate(r.createdAt)}
                </TableCell>
              </TableRow>
            ))}
            {!shown.length && (
              <TableRow>
                <TableCell colSpan={7} className="py-10 text-center text-sm text-muted-foreground">
                  No runs match.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
