import { Suspense } from "react";
import { connection } from "next/server";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { listRuns } from "@/lib/store";

async function Shell({ children }: { children: React.ReactNode }) {
  await connection();
  const runs = await listRuns();
  return (
    <SidebarProvider>
      <AppSidebar running={runs.filter((r) => r.status === "running").length} credits={runs.reduce((n, r) => n + r.credits, 0)} />
      <SidebarInset className="min-w-0">{children}</SidebarInset>
    </SidebarProvider>
  );
}

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={null}>
      <Shell>{children}</Shell>
    </Suspense>
  );
}
