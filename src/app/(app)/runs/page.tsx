import { Suspense } from "react";
import { connection } from "next/server";
import { NewResearchButton } from "@/components/app-sidebar";
import { PageBody, PageHeader, PageTitle } from "@/components/page-header";
import { RunsTable } from "@/components/runs-table";
import { getSession } from "@/lib/auth";
import { toRow } from "@/lib/rows";
import { Skeleton } from "@/components/ui/skeleton";
import { visibleRuns } from "@/lib/access";

async function List() {
  await connection();
  const [runs, session] = await Promise.all([visibleRuns(), getSession()]);
  return <RunsTable rows={runs.map(toRow)} demo={!!session?.demo} />;
}

export default function RunsPage() {
  return (
    <>
      <PageHeader trail={[{ label: "Research runs" }]} actions={<NewResearchButton />} />
      <PageBody>
        <PageTitle title="Research runs" description="Every run, newest first. Open one to see its posts and the evidence behind them." />
        <div className="mt-8">
          <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
            <List />
          </Suspense>
        </div>
      </PageBody>
    </>
  );
}
