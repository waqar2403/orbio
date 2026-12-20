import { Suspense } from "react";
import { ListTree, MessagesSquare, SquarePen } from "lucide-react";
import { EngineGlyph } from "@/components/engine-glyph";
import { PageBody, PageHeader } from "@/components/page-header";
import { NewRunForm } from "@/components/new-run-form";
import { PlatformStack } from "@/components/platform-icon";
import { ALL_SOURCES } from "@/lib/types";
import { cookies } from "next/headers";
import { getSession } from "@/lib/auth";
import { DEVICE_COOKIE, runsLeft, TRIAL_RUNS, unlimited } from "@/lib/trials";

import { Skeleton } from "@/components/ui/skeleton";

const HOW = [
  { icon: ListTree, title: "Reads your site", text: "Orbio looks for pages that describe your feature and saves the passages that explain how it works." },
  {
    icon: MessagesSquare,
    title: "Finds conversations",
    text: "It searches social posts, Q&A, GitHub issues and reviews for recurring problems, and checks each quote against the original text.",
  },
  {
    icon: SquarePen,
    title: "Creates your content",
    text: "Orbio writes the number of posts you ask for, each from a different angle and in the tone you pick. Every post is checked before you see it.",
  },
];

// Free runs left on this device, unless the account has no limit.
async function FormWithAllowance() {
  const session = await getSession();
  const limited = session && !unlimited(session);
  const trial = limited ? { limit: TRIAL_RUNS, left: runsLeft((await cookies()).get(DEVICE_COOKIE)?.value) } : undefined;
  // Vercel stops a request after its time limit, so a short Quick run is the safe default there.
  return <NewRunForm trial={trial} defaultDepth={process.env.VERCEL ? "quick" : "standard"} />;
}

export default function NewResearchPage() {
  return (
    <>
      <PageHeader trail={[{ label: "New research" }]} />
      <PageBody>
        <div className="mx-auto grid max-w-5xl gap-8">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">New research</h1>
            <p className="mt-1 text-muted-foreground">Tell Orbio which feature to research and who it helps.</p>
          </div>
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
            <section className="rounded-2xl border p-6 sm:p-8">
              <Suspense fallback={<Skeleton className="h-96 w-full" />}>
                <FormWithAllowance />
              </Suspense>
            </section>
            <aside className="grid content-start gap-6 text-sm">
              <p className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <EngineGlyph /> How a run works
              </p>
              <ol className="-mt-1 grid gap-5">
                {HOW.map((h) => (
                  <li key={h.title} className="flex gap-3">
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-brand-soft text-brand">
                      <h.icon className="size-4" />
                    </span>
                    <div>
                      <div className="font-medium">{h.title}</div>
                      <p className="mt-0.5 text-muted-foreground">{h.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="grid gap-3 border-t pt-5 text-muted-foreground">
                <div className="flex items-center gap-2">
                  <PlatformStack platforms={ALL_SOURCES} />
                </div>
              </div>
            </aside>
          </div>
        </div>
      </PageBody>
    </>
  );
}
