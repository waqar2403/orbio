"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { CalendarDays, ChevronRight, LayoutDashboard, List, LogOut, Plus, Settings } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuAction,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import type { Run } from "@/lib/types";
import { OrbioMark, Wordmark } from "./brand";
import { ProductLogo } from "./product-logo";

export type SidebarRun = { id: string; name: string; domain: string; feature: string; status: Run["status"] };
export type SidebarUser = { email: string; demo: boolean } | null;

// Sent when a run on screen finishes, so the sidebar shows it straight away.
export const RUNS_CHANGED = "orbio:runs-changed";

export function AppSidebar({ runs: initial = [], user = null }: { runs?: SidebarRun[]; user?: SidebarUser }) {
  const path = usePathname();
  // The layout draws the sidebar once and keeps it while you move between pages, so the list is
  // fetched again on every page change, on returning to the tab, and when a run on screen finishes.
  const [latest, setLatest] = useState<SidebarRun[] | null>(null);
  useEffect(() => {
    let gone = false;
    const load = () => {
      fetch("/api/runs", { cache: "no-store", signal: AbortSignal.timeout(15_000) })
        .then((r) => (r.ok ? r.json() : null))
        .then((d: { runs?: SidebarRun[] } | null) => {
          if (!gone && d?.runs) setLatest(d.runs);
        })
        .catch(() => {});
    };
    const wake = () => {
      if (document.visibilityState === "visible") load();
    };
    load();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("focus", wake);
    window.addEventListener(RUNS_CHANGED, load);
    return () => {
      gone = true;
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("focus", wake);
      window.removeEventListener(RUNS_CHANGED, load);
    };
  }, [path]);
  const all = latest ?? initial;
  // Research shows in the folder once it reaches 100%; until then the Overview badge counts it.
  const runs = all.filter((r) => r.status !== "running");
  const router = useRouter();
  const active = (href: string) => path === href || path.startsWith(`${href}/`);
  const running = all.filter((r) => r.status === "running").length;
  // Overview works like a folder: it opens on the overview and on any run, and the arrow toggles it.
  const [open, setOpen] = useState(() => active("/dashboard") || active("/runs"));

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton size="lg" asChild tooltip="Orbio">
              <Link href="/dashboard">
                <span className="grid size-8 shrink-0 place-items-center">
                  <OrbioMark className="!size-8" />
                </span>
                <span className="grid leading-tight">
                  <Wordmark className="text-lg" />
                  <span className="text-xs text-muted-foreground">Your AI content engine</span>
                </span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            {/* gap-1 keeps Overview and Planner apart when the sidebar is collapsed to icons. */}
            <SidebarMenu className="gap-1">
              <SidebarMenuItem className="mb-2">
                <SidebarMenuButton
                  asChild
                  tooltip="New research"
                  className="justify-center rounded-full bg-primary text-primary-foreground hover:bg-primary/90 hover:text-primary-foreground active:bg-primary/90 active:text-primary-foreground data-[active=true]:bg-primary data-[active=true]:text-primary-foreground"
                  isActive={active("/research/new")}
                >
                  <Link href="/research/new">
                    <Plus />
                    <span>New research</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>

              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={path === "/dashboard"} tooltip="Overview">
                  <Link href="/dashboard" onClick={() => setOpen(true)}>
                    <LayoutDashboard />
                    <span>Overview</span>
                  </Link>
                </SidebarMenuButton>
                {running > 0 && (
                  <SidebarMenuBadge className="right-8 gap-1.5 text-brand" title={`${running} researching`}>
                    <span className="size-1.5 animate-dot rounded-full bg-brand" />
                    {running}
                  </SidebarMenuBadge>
                )}
                <SidebarMenuAction onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="sidebar-runs" aria-label={open ? "Hide research runs" : "Show research runs"}>
                  <ChevronRight className={cn("transition-transform duration-150", open && "rotate-90")} />
                </SidebarMenuAction>
                {open && (
                  <SidebarMenuSub id="sidebar-runs" className="max-h-[50vh] overflow-y-auto">
                    {runs.length === 0 && <li className="px-2 py-1.5 text-xs text-muted-foreground">No research yet</li>}
                    {runs.map((r) => (
                      <SidebarMenuSubItem key={r.id}>
                        <SidebarMenuSubButton asChild isActive={path === `/runs/${r.id}`} className="h-auto items-start py-1.5">
                          <Link href={`/runs/${r.id}`} title={`${r.name}: ${r.feature}`}>
                            {/* The product's icon. A run that failed or found too little evidence keeps its red or amber dot on the corner. */}
                            <span className="relative mt-0.5 shrink-0">
                              <ProductLogo domain={r.domain} name={r.name} className="size-6 rounded-md text-[11px]" />
                              {(r.status === "failed" || r.status === "abstained") && (
                                <span
                                  aria-hidden
                                  className={cn("absolute -right-0.5 -bottom-0.5 size-2 rounded-full ring-2 ring-sidebar", r.status === "failed" ? "bg-destructive" : "bg-amber-500")}
                                />
                              )}
                            </span>
                            <span className="grid min-w-0 leading-tight">
                              <span className="truncate">{r.name}</span>
                              <span className="truncate text-xs text-muted-foreground">{r.feature}</span>
                            </span>
                          </Link>
                        </SidebarMenuSubButton>
                      </SidebarMenuSubItem>
                    ))}
                    <SidebarMenuSubItem>
                      <SidebarMenuSubButton asChild isActive={path === "/runs"} size="sm" className="h-8 text-muted-foreground">
                        <Link href="/runs">
                          <List />
                          <span>All research runs</span>
                        </Link>
                      </SidebarMenuSubButton>
                    </SidebarMenuSubItem>
                  </SidebarMenuSub>
                )}
              </SidebarMenuItem>

              <SidebarMenuItem>
                <SidebarMenuButton asChild isActive={active("/planner")} tooltip="Planner">
                  <Link href="/planner">
                    <CalendarDays />
                    <span>Planner</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton asChild isActive={active("/settings")} tooltip="Settings">
              <Link href="/settings">
                <Settings />
                <span>Settings</span>
              </Link>
            </SidebarMenuButton>
          </SidebarMenuItem>
          {user && (
            <SidebarMenuItem>
              <div className="flex min-h-11 items-center gap-2 rounded-md px-2 py-1.5 group-data-[collapsible=icon]:hidden">
                <span aria-hidden className="grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-brand-ink uppercase">
                  {user.demo ? "D" : user.email[0]}
                </span>
                <span className="grid min-w-0 flex-1 leading-tight">
                  <span className="truncate text-sm">{user.demo ? "Demo account" : user.email}</span>
                  {user.demo && <span className="text-xs text-muted-foreground">Shared, for trying Orbio</span>}
                </span>
                <button
                  type="button"
                  onClick={signOut}
                  className="grid size-8 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none"
                  aria-label="Sign out"
                  title="Sign out"
                >
                  <LogOut className="size-4" />
                </button>
              </div>
            </SidebarMenuItem>
          )}
        </SidebarMenu>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

export function NewResearchButton() {
  return (
    <Link
      href="/research/new"
      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3.5 md:hidden text-sm font-medium text-primary-foreground transition-transform hover:bg-primary/90 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none active:scale-[0.97]"
    >
      <Plus className="size-4" /> New research
    </Link>
  );
}
