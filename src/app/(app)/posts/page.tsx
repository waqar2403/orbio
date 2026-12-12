import { Suspense } from "react";
import { connection } from "next/server";
import { NewResearchButton } from "@/components/app-sidebar";
import { PageBody, PageHeader, PageTitle } from "@/components/page-header";
import { PostsLibrary } from "@/components/posts-library";
import { postItems } from "@/lib/posts";
import { Skeleton } from "@/components/ui/skeleton";
import { listRuns } from "@/lib/store";

async function Library() {
  await connection();
  const items = postItems(listRuns());
  return <PostsLibrary items={items} />;
}

export default function PostsPage() {
  return (
    <>
      <PageHeader trail={[{ label: "Posts" }]} actions={<NewResearchButton />} />
      <PageBody>
        <PageTitle title="Posts" description="Every post from every run, shown the way it will look. Copy one, or open it to edit and send." />
        <div className="mt-8">
          <Suspense fallback={<Skeleton className="h-72 w-full rounded-xl" />}>
            <Library />
          </Suspense>
        </div>
      </PageBody>
    </>
  );
}
