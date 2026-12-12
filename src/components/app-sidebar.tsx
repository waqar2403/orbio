"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CalendarDays, LayoutDashboard, ListChecks, Plus, Settings } from "lucide-react";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { OrbioMark } from "./brand";
import { EngineGlyph } from "@/components/engine-glyph";

const WORK = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/planner", label: "Planner", icon: CalendarDays },
  { href: "/runs", label: "Research runs", icon: ListChecks, live: true },
];

export function AppSidebar({ running, credits }: { running: number; credits: number }) {
  const path = usePathname();
  const active = (href: string) => path === href || path.startsWith(`${href}/`);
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
                  <span className="text-[15px] font-semibold tracking-tight">Orbio</span>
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
            <SidebarMenu>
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
              {WORK.map((n) => (
                <SidebarMenuItem key={n.href}>
                  <SidebarMenuButton asChild isActive={active(n.href)} tooltip={n.label}>
                    <Link href={n.href}>
                      <n.icon />
                      <span>{n.label}</span>
                    </Link>
                  </SidebarMenuButton>
                  {n.live && running > 0 && (
                    <SidebarMenuBadge className="gap-1.5 text-brand">
                      <span className="size-1.5 animate-dot rounded-full bg-brand" />
                      {running}
                    </SidebarMenuBadge>
                  )}
                </SidebarMenuItem>
              ))}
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
        </SidebarMenu>
        <div className="surface-engine grid gap-2 rounded-lg p-3 group-data-[collapsible=icon]:hidden">
          <div className="flex items-center gap-2">
            <EngineGlyph />
            <span className="text-xs text-white/65">Olostep credits used</span>
          </div>
          <span className="font-data text-2xl leading-none font-black text-white tabular-nums">{credits.toLocaleString()}</span>
          <DotMeter value={credits} />
        </div>
      </SidebarFooter>
      <SidebarRail />
    </Sidebar>
  );
}

// A row of dots, one per 50 credits, capped at 20.
function DotMeter({ value }: { value: number }) {
  const lit = Math.min(20, Math.ceil(value / 50));
  return (
    <div className="flex gap-[3px]" aria-hidden>
      {Array.from({ length: 20 }, (_, i) => (
        <span key={i} className={`size-[5px] rounded-full ${i < lit ? "bg-engine-dot" : "bg-white/15"}`} />
      ))}
    </div>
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
