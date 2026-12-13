import { Suspense } from "react";
import { connection } from "next/server";
import { NewResearchButton } from "@/components/app-sidebar";
import { PageBody, PageHeader } from "@/components/page-header";
import { Planner } from "@/components/planner";
import { Skeleton } from "@/components/ui/skeleton";
import { postGroups } from "@/lib/posts";
import { visibleRuns } from "@/lib/access";
import { getSession } from "@/lib/auth";
import { getSettings } from "@/lib/user-settings";

async function Entries() {
  await connection();
  const [runs, session] = await Promise.all([visibleRuns(), getSession()]);
  const live = session && !session.demo ? ((await getSettings(session.uid)).postiz?.channels.map((c) => c.name) ?? []) : [];
  return <Planner groups={postGroups(runs)} live={live} />;
}

export default function PlannerPage() {
  return (
    <>
      <PageHeader trail={[{ label: "Planner" }]} actions={<NewResearchButton />} />
      <PageBody>
        <Suspense fallback={<Skeleton className="h-[65vh] w-full rounded-xl" />}>
          <Entries />
        </Suspense>
      </PageBody>
    </>
  );
}
