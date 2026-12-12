import { Suspense } from "react";
import { connection } from "next/server";
import { NewResearchButton } from "@/components/app-sidebar";
import { PageBody, PageHeader } from "@/components/page-header";
import { Planner } from "@/components/planner";
import { Skeleton } from "@/components/ui/skeleton";
import { postGroups } from "@/lib/posts";
import { listRuns } from "@/lib/store";

async function Entries() {
  await connection();
  return <Planner groups={postGroups(await listRuns())} />;
}

export default function PlannerPage() {
  return (
    <>
      <PageHeader trail={[{ label: "Planner" }]} actions={<NewResearchButton />} />
      <PageBody>
        <Suspense fallback={<Skeleton className="h-[65vh] w-full rounded-2xl" />}>
          <Entries />
        </Suspense>
      </PageBody>
    </>
  );
}
