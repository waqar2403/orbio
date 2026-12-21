import { Suspense } from "react";
import { connection } from "next/server";
import { AppSidebar } from "@/components/app-sidebar";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { visibleRuns } from "@/lib/access";
import { getSession } from "@/lib/auth";
import { hostname } from "@/lib/format";

async function Shell({ children }: { children: React.ReactNode }) {
  await connection();
  const [runs, session] = await Promise.all([visibleRuns(), getSession()]);
  return (
    <SidebarProvider>
      <AppSidebar
        runs={runs.map((r) => ({ id: r.id, name: r.brief?.name ?? hostname(r.input.productUrl), domain: hostname(r.input.productUrl), feature: r.input.feature, status: r.status }))}
        user={session && !session.open ? { email: session.email, demo: !!session.demo } : null}
      />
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
