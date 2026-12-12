import { Suspense } from "react";
import { connection } from "next/server";
import { NewResearchButton } from "@/components/app-sidebar";
import { PageBody, PageHeader, PageTitle } from "@/components/page-header";
import { RunsTable } from "@/components/runs-table";
import { toRow } from "@/lib/rows";
import { Skeleton } from "@/components/ui/skeleton";
import { listRuns } from "@/lib/store";

async function List() {
  await connection();
  return <RunsTable rows={(await listRuns()).map(toRow)} />;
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
