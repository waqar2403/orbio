import { Suspense } from "react";
import { ListTree, MessagesSquare, SquarePen } from "lucide-react";
import { EngineGlyph } from "@/components/engine-glyph";
import { PageBody, PageHeader } from "@/components/page-header";
import { NewRunForm } from "@/components/new-run-form";
import { PlatformStack } from "@/components/platform-icon";
import { Skeleton } from "@/components/ui/skeleton";

const HOW = [
  { icon: ListTree, title: "Reads your site", text: "Olostep Maps ranks your pages for the feature, and Olostep Scrape reads the best ones for product facts." },
  {
    icon: MessagesSquare,
    title: "Finds real conversations",
    text: "Olostep Search and Scrape find people describing the problem on six platforms. Each quote must match its source word for word.",
  },
  { icon: SquarePen, title: "Makes checked posts", text: "Orbio writes stories, posts and media from those quotes. Olostep Answers checks each story's key claim on the live web." },
];

export default function NewResearchPage() {
  return (
    <>
      <PageHeader trail={[{ label: "New research" }]} />
      <PageBody>
        <div className="mx-auto grid max-w-5xl gap-8">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">New research</h1>
            <p className="mt-1 text-muted-foreground">Tell Orbio what you sell and who buys it. The research runs on live web data from Olostep.</p>
          </div>
          <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_300px]">
            <section className="rounded-2xl border p-6 sm:p-8">
              <Suspense fallback={<Skeleton className="h-96 w-full" />}>
                <NewRunForm />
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
                  <PlatformStack platforms={["x", "reddit", "hn", "indiehackers", "producthunt", "stackoverflow"]} />
                </div>
              </div>
            </aside>
          </div>
        </div>
      </PageBody>
    </>
  );
}
