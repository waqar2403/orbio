"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Download, FileText, Film, ImageIcon, Loader2, RotateCw, Rows3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { MediaChoice, MediaKind, Post, Run } from "@/lib/types";

type Tab = "image" | "carousel" | "video";
type Size = NonNullable<MediaChoice["size"]>;
const SIZE_LABEL: Record<Size, string> = { landscape: "16:9", square: "1:1", portrait: "4:5" };
const ASPECT: Record<Size, string> = { landscape: "aspect-[16/9]", square: "aspect-square", portrait: "aspect-[4/5]" };

function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; label: React.ReactNode }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-full border bg-muted/60 p-0.5">
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          role="radio"
          aria-checked={value === o.v}
          onClick={() => onChange(o.v)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
            value === o.v ? "bg-background font-medium shadow-sm" : "text-muted-foreground hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

type VideoState = { status: "none" | "rendering" | "ready" | "failed"; error?: string; updatedAt?: number };

function useVideo(runId: string, storyId: string, active: boolean) {
  const [state, setState] = useState<VideoState | null>(null);
  useEffect(() => {
    if (!active) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const s: VideoState = await fetch(`/api/video/${runId}/${storyId}`).then((r) => r.json()).catch(() => ({ status: "none" }));
      if (stop) return;
      setState(s);
      if (s.status === "rendering") timer = setTimeout(tick, 1500);
    };
    tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [runId, storyId, active, state?.status === "rendering"]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = async () => {
    setState({ status: "rendering" });
    const s = await fetch(`/api/video/${runId}/${storyId}`, { method: "POST" }).then((r) => r.json());
    setState(s.error ? { status: "failed", error: s.error } : s);
  };
  return { state, start };
}

export function MediaPanel({ run, post, onPostChange }: { run: Run; post: Post; onPostChange: (p: Post) => void }) {
  const chosen: MediaChoice = post.media ?? { kind: "quote" };
  const [tab, setTab] = useState<Tab>(chosen.kind === "carousel" ? "carousel" : chosen.kind === "video" ? "video" : "image");
  const [kind, setKind] = useState<"quote" | "proof">(chosen.kind === "proof" ? "proof" : "quote");
  const [size, setSize] = useState<Size>(chosen.size ?? "landscape");
  const [saving, setSaving] = useState(false);
  const video = useVideo(run.id, post.storyId, tab === "video");
  const base = `/api/visual/${run.id}/${post.storyId}`;
  const slides = 1 + Math.min(3, (run.clusters?.find((c) => c.id === run.stories?.find((s) => s.id === post.storyId)?.clusterId)?.quotes ?? []).filter((q) => q.verified).length) + 2;
  const file = `orbio-${run.id}-${post.storyId.toLowerCase()}`;

  const current: MediaChoice = tab === "image" ? { kind, size } : { kind: tab as MediaKind };
  const isChosen = chosen.kind === current.kind && (tab !== "image" || (chosen.size ?? "landscape") === size);

  async function choose() {
    setSaving(true);
    try {
      const res = await fetch(`/api/runs/${run.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ storyId: post.storyId, media: current }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "Couldn't save");
      onPostChange(data.post);
      toast.success("This will be attached when you send the post");
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  const canChoose = tab !== "video" || video.state?.status === "ready";

  return (
    <section aria-label="Media" className="grid min-w-0 grid-cols-1 gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Seg<Tab>
          label="Media type"
          value={tab}
          onChange={setTab}
          options={[
            { v: "image", label: <><ImageIcon className="size-3.5" /> Image</> },
            { v: "carousel", label: <><Rows3 className="size-3.5" /> Carousel</> },
            { v: "video", label: <><Film className="size-3.5" /> Video</> },
          ]}
        />
        {run.status !== "running" &&
          (isChosen ? (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-brand">
              <Check className="size-3.5" /> Attached to post
            </span>
          ) : (
            <Button size="xs" variant="outline" onClick={choose} disabled={saving || !canChoose}>
              {saving ? <Loader2 className="animate-spin" /> : <Check />} Use with post
            </Button>
          ))}
      </div>

      {tab === "image" && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <Seg label="Design" value={kind} onChange={setKind} options={[{ v: "quote", label: "Quote" }, { v: "proof", label: "Proof" }]} />
            <Seg label="Size" value={size} onChange={setSize} options={(Object.keys(SIZE_LABEL) as Size[]).map((v) => ({ v, label: SIZE_LABEL[v] }))} />
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            key={`${kind}-${size}`}
            src={`${base}?kind=${kind}&size=${size}&v=${post.editedAt ?? 0}`}
            alt={`${kind === "quote" ? "Quote" : "Proof"} image, ${SIZE_LABEL[size]}`}
            loading="lazy"
            className={cn("w-full rounded-xl border bg-muted object-cover", ASPECT[size], size !== "landscape" && "mx-auto max-w-[320px]")}
          />
          <a href={`${base}?kind=${kind}&size=${size}`} download={`${file}-${kind}-${SIZE_LABEL[size].replace(":", "x")}.png`} className="inline-flex items-center gap-1 justify-self-start text-xs text-muted-foreground hover:text-foreground">
            <Download className="size-3.5" /> Download PNG
          </a>
        </>
      )}

      {tab === "carousel" && (
        <>
          <p className="text-xs text-muted-foreground">
            {slides} slides: the problem, what people said, the fix. LinkedIn shows it as a swipeable post; X gets the first 4.
          </p>
          <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
            {Array.from({ length: slides }, (_, i) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                key={i}
                src={`${base}?kind=slide&n=${i}&size=portrait`}
                alt={`Slide ${i + 1} of ${slides}`}
                loading="lazy"
                className="aspect-[4/5] w-36 shrink-0 snap-start rounded-lg border bg-muted object-cover"
              />
            ))}
          </div>
          <a href={`/api/carousel/${run.id}/${post.storyId}`} className="inline-flex items-center gap-1 justify-self-start text-xs text-muted-foreground hover:text-foreground">
            <FileText className="size-3.5" /> Download PDF for LinkedIn
          </a>
        </>
      )}

      {tab === "video" && (
        <>
          {!video.state ? (
            <div className="aspect-[4/5] w-full max-w-[320px] justify-self-center rounded-xl border bg-muted" />
          ) : video.state.status === "ready" ? (
            <>
              <video
                key={video.state.updatedAt}
                src={`/api/video/${run.id}/${post.storyId}?file=1&v=${video.state.updatedAt}`}
                controls
                playsInline
                muted
                className="aspect-[4/5] w-full max-w-[320px] justify-self-center rounded-xl border bg-black"
              />
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <a href={`/api/video/${run.id}/${post.storyId}?file=1&download=1`} className="inline-flex items-center gap-1 hover:text-foreground">
                  <Download className="size-3.5" /> Download MP4
                </a>
                <button type="button" onClick={video.start} className="inline-flex items-center gap-1 hover:text-foreground">
                  <RotateCw className="size-3.5" /> Render again
                </button>
              </div>
            </>
          ) : (
            <div className="grid aspect-[4/5] w-full max-w-[320px] place-items-center justify-self-center rounded-xl border border-dashed p-6 text-center">
              {video.state.status === "rendering" ? (
                <div className="grid justify-items-center gap-3">
                  <div className="grid grid-cols-6 gap-1" aria-hidden>
                    {Array.from({ length: 12 }, (_, i) => (
                      <span key={i} className="size-1.5 animate-dot rounded-full bg-brand" style={{ animationDelay: `${(i % 6) * 110 + Math.floor(i / 6) * 70}ms` }} />
                    ))}
                  </div>
                  <p className="text-sm font-medium">Rendering the video</p>
                  <p className="text-xs text-muted-foreground">Usually under 20 seconds</p>
                </div>
              ) : (
                <div className="grid justify-items-center gap-3">
                  <Film className="size-6 text-brand" />
                  <p className="text-sm font-medium">A video under 30 seconds</p>
                  <p className="text-xs text-muted-foreground">Made from the carousel slides with real quotes. Rendered on this machine.</p>
                  {video.state.status === "failed" && <p className="text-xs text-destructive">{video.state.error}</p>}
                  <Button size="sm" onClick={video.start}>
                    <Film /> {video.state.status === "failed" ? "Try again" : "Make video"}
                  </Button>
                </div>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
