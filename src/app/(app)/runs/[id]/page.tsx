import { Suspense } from "react";
import { connection } from "next/server";
import { PageBody, PageHeader } from "@/components/page-header";
import { RunDetail } from "@/components/run/run-detail";
import { Skeleton } from "@/components/ui/skeleton";
import { hostname } from "@/lib/format";
import { readRun } from "@/lib/access";
import { getSession } from "@/lib/auth";

async function Content({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  const run = /^[a-z0-9-]+$/.test(id) ? await readRun(id) : null;
  const demo = !!(await getSession())?.demo;
  return (
    <>
      <PageHeader trail={[{ label: "Research runs", href: "/runs" }, { label: run ? (run.brief?.name ?? hostname(run.input.productUrl)) : "Not found" }]} />
      <PageBody>
        <RunDetail id={id} initial={run} canDelete={!(demo && run?.sample)} />
      </PageBody>
    </>
  );
}

export default function RunPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Suspense
      fallback={
        <PageBody>
          <Skeleton className="h-10 w-72" />
          <Skeleton className="mt-6 h-28 w-full" />
          <Skeleton className="mt-6 h-96 w-full" />
        </PageBody>
      }
    >
      <Content params={params} />
    </Suspense>
  );
}
