"use client";

import { Check, CircleDashed, CircleX, Loader2, MinusCircle, ShieldAlert, ShieldCheck, ShieldQuestion } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PlatformIcon } from "@/components/platform-icon";
import { STATUS_LABEL } from "@/lib/format";
import { PLATFORM_LABEL, type Platform, type Run, type StepState } from "@/lib/types";

export function copy(text: string, what: string) {
  navigator.clipboard.writeText(text).then(
    () => toast.success(`${what} copied`),
    () => toast.error("Couldn't copy to the clipboard"),
  );
}

export function StatusBadge({ status, className }: { status: Run["status"]; className?: string }) {
  if (status === "running")
    return (
      <Badge variant="secondary" className={cn("gap-1", className)}>
        <Loader2 className="animate-spin" /> Running
      </Badge>
    );
  if (status === "done") return <Badge className={cn("bg-brand text-brand-foreground", className)}>Ready</Badge>;
  if (status === "failed") return <Badge variant="destructive" className={className}>Failed</Badge>;
  return (
    <Badge variant="outline" className={cn("border-warn/40 text-warn", className)}>
      {STATUS_LABEL[status]}
    </Badge>
  );
}

export function PlatformTag({ platform, className }: { platform: Platform; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs text-muted-foreground", className)}>
      <PlatformIcon platform={platform} className="size-3.5" />
      {PLATFORM_LABEL[platform]}
    </span>
  );
}

export function Verdict({ v }: { v: "supported" | "unclear" | "contradicted" }) {
  if (v === "supported")
    return (
      <span className="inline-flex items-center gap-1 text-sm font-medium text-brand">
        <ShieldCheck className="size-4" /> Supported
      </span>
    );
  if (v === "contradicted")
    return (
      <span className="inline-flex items-center gap-1 text-sm font-medium text-destructive">
        <ShieldAlert className="size-4" /> Contradicted
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 text-sm font-medium text-warn">
      <ShieldQuestion className="size-4" /> Unclear
    </span>
  );
}

export function StepIcon({ status }: { status: StepState["status"] }) {
  return {
    waiting: <CircleDashed className="size-4 text-muted-foreground/50" aria-label="Waiting" />,
    running: <Loader2 className="size-4 animate-spin" aria-label="Running" />,
    done: <Check className="size-4 text-brand" aria-label="Done" />,
    failed: <CircleX className="size-4 text-destructive" aria-label="Failed" />,
    skipped: <MinusCircle className="size-4 text-muted-foreground/50" aria-label="Skipped" />,
  }[status];
}

export function Notice({ tone, title, children, action }: { tone: "warn" | "error" | "info"; title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "flex flex-wrap items-start justify-between gap-4 rounded-xl border p-4",
        tone === "error" && "border-destructive/30 bg-destructive/5",
        tone === "warn" && "border-warn/30 bg-warn/5",
        tone === "info" && "bg-muted/40",
      )}
    >
      <div className="min-w-0">
        <div className="text-sm font-medium">{title}</div>
        <div className="mt-0.5 text-sm text-muted-foreground">{children}</div>
      </div>
      {action}
    </div>
  );
}

export function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <div className="text-xs text-muted-foreground">{label}</div>
      {value === "Pending" ? (
        <div className="mt-2 flex h-9 items-center gap-1" aria-label="Pending">
          {[0, 1, 2].map((i) => (
            <span key={i} className="size-1.5 animate-dot rounded-full bg-muted-foreground/50" style={{ animationDelay: `${i * 160}ms` }} />
          ))}
        </div>
      ) : (
        <div className="mt-2 font-data text-4xl leading-none font-black tabular-nums">{value}</div>
      )}
      {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

export function EmptyState({ icon, title, children, action }: { icon?: React.ReactNode; title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <div className="relative grid place-items-center overflow-hidden rounded-xl border border-dashed px-6 py-14 text-center">
      {icon && <div className="mb-3 grid size-10 place-items-center rounded-full bg-muted text-muted-foreground [&>svg]:size-5">{icon}</div>}
      <div className="font-medium">{title}</div>
      {children && <p className="mt-1 max-w-sm text-sm text-muted-foreground">{children}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
