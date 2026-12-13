"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Search, Trash2 } from "lucide-react";
import { Dialog } from "@/components/ui/dialog";
import { DeleteDialog } from "./run/run-detail";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatDate, STATUS_LABEL } from "@/lib/format";
import { EmptyState, StatusBadge } from "./run/bits";

import type { RunRow } from "@/lib/rows";

const FILTERS = ["all", "done", "running", "abstained", "failed"] as const;

export function RunsTable({ rows, compact, demo }: { rows: RunRow[]; compact?: boolean; demo?: boolean }) {
  const router = useRouter();
  const [removing, setRemoving] = useState<RunRow | null>(null);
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
              <TableHead className="text-right">Posts</TableHead>
              <TableHead className="hidden text-right md:table-cell">Started</TableHead>
              {!compact && (
                <TableHead className="w-12 pr-3">
                  <span className="sr-only">Delete</span>
                </TableHead>
              )}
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
                <TableCell className="text-right font-mono tabular-nums">{r.posts}</TableCell>
                <TableCell className="hidden text-right text-sm whitespace-nowrap text-muted-foreground md:table-cell" suppressHydrationWarning>
                  {formatDate(r.createdAt)}
                </TableCell>
                {!compact && (
                  <TableCell className="pr-3 text-right">
                    {r.status !== "running" && !(demo && r.sample) && (
                      <Button
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Delete ${r.name}`}
                        title="Delete research"
                        className="text-muted-foreground hover:text-destructive"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRemoving(r);
                        }}
                      >
                        <Trash2 />
                      </Button>
                    )}
                  </TableCell>
                )}
              </TableRow>
            ))}
            {!shown.length && (
              <TableRow>
                <TableCell colSpan={compact ? 5 : 6} className="py-10 text-center text-sm text-muted-foreground">
                  No runs match.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
      <Dialog open={!!removing} onOpenChange={(o) => !o && setRemoving(null)}>
        {removing && (
          <DeleteDialog
            id={removing.id}
            name={removing.name}
            onCancel={() => setRemoving(null)}
            onDone={() => {
              setRemoving(null);
              router.refresh();
            }}
          />
        )}
      </Dialog>
    </div>
  );
}
