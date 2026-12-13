"use client";

import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Check, ChevronDown, Download, Expand, FileText, Film, ImageIcon, Loader2, Pause, Play, Plus, RotateCw, Rows3 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { mediaQuery } from "@/lib/format";
import { DECKS, LAYOUTS, postKey, SOUNDS, THEMES, type Deck, type ImageLayout, type MediaChoice, type Post, type Run, type Sound, type Theme } from "@/lib/types";
import { Lightbox, type LightboxItem } from "./lightbox";

type Tab = "image" | "carousel" | "video";
type Size = NonNullable<MediaChoice["size"]>;
const SIZE_LABEL: Record<Size, string> = { landscape: "16:9", square: "1:1", portrait: "4:5" };
const ASPECT: Record<Size, string> = { landscape: "aspect-[16/9]", square: "aspect-square", portrait: "aspect-[4/5]" };
const IMAGE_LAYOUTS = Object.keys(LAYOUTS) as ImageLayout[];

// A segmented control for a few short options.
function Seg<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; label: React.ReactNode }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex w-fit rounded-full border bg-muted/60 p-0.5">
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

// Wrapping pill choices, for options with longer names.
function Choices<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; label: React.ReactNode; title?: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <button
          key={o.v}
          type="button"
          role="radio"
          title={o.title}
          aria-checked={value === o.v}
          onClick={() => onChange(o.v)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
            value === o.v ? "border-brand bg-brand-soft font-medium text-brand-ink" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5">
      <span className="text-xs font-medium text-muted-foreground">{label}</span>
      {children}
    </div>
  );
}

function Swatch({ theme }: { theme: Theme }) {
  const [a, b] = THEMES[theme].swatch;
  return <span aria-hidden className="size-3.5 shrink-0 rounded-full border border-black/10" style={{ background: `linear-gradient(135deg, ${a} 50%, ${b} 50%)` }} />;
}

// Sound previews share one audio element, so only one plays at a time.
function SoundPicker({ value, onChange }: { value: Sound; onChange: (s: Sound) => void }) {
  const audio = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState<Sound | null>(null);
  useEffect(() => () => audio.current?.pause(), []);

  function toggle(s: Sound) {
    if (!audio.current) {
      audio.current = new Audio();
      audio.current.onended = () => setPlaying(null);
    }
    const a = audio.current;
    if (playing === s) {
      a.pause();
      setPlaying(null);
      return;
    }
    a.src = `/sounds/${s}.m4a`;
    a.currentTime = 0;
    a.play().then(
      () => setPlaying(s),
      () => toast.error("Your browser blocked the preview"),
    );
  }

  return (
    <div role="radiogroup" aria-label="Sound" className="grid grid-cols-2 gap-1.5">
      {(Object.keys(SOUNDS) as Sound[]).map((s) => {
        const on = value === s;
        return (
          <div key={s} className={cn("flex items-center rounded-lg border transition-colors", on ? "border-brand bg-brand-soft" : "hover:bg-muted/60")}>
            <button
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => onChange(s)}
              className="grid min-w-0 flex-1 gap-0.5 rounded-lg px-2.5 py-1.5 text-left focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
            >
              <span className={cn("text-xs font-medium", on && "text-brand-ink")}>{SOUNDS[s].label}</span>
              <span className="text-[11px] leading-snug text-muted-foreground">{SOUNDS[s].blurb}</span>
            </button>
            {s !== "none" && (
              <button
                type="button"
                onClick={() => toggle(s)}
                aria-label={`${playing === s ? "Stop" : "Play"} the ${SOUNDS[s].label} preview`}
                className="mr-1 grid size-7 shrink-0 place-items-center rounded-full text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {playing === s ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}

function ExpandHint({ small }: { small?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "absolute grid place-items-center rounded-full bg-black/55 text-white opacity-80 transition-opacity group-hover:opacity-100",
        small ? "top-1.5 right-1.5 size-6" : "top-2 right-2 size-8",
      )}
    >
      <Expand className={small ? "size-3" : "size-4"} />
    </span>
  );
}

// Where video is going: the user's own video agent. A placeholder until integrations ship.
const VIDEO_TOOLS = [
  { name: "Runway", domain: "runwayml.com" },
  { name: "Sora", domain: "openai.com" },
  { name: "Veo", domain: "deepmind.google" },
  { name: "Kling", domain: "klingai.com" },
  { name: "Pika", domain: "pika.art" },
  { name: "Luma", domain: "lumalabs.ai" },
  { name: "HeyGen", domain: "heygen.com" },
];

function VideoAgents() {
  return (
    <div className="grid justify-items-center gap-4 rounded-xl border bg-muted/30 px-4 py-5 text-center">
      <div className="grid justify-items-center gap-1.5">
        <span className="grid size-10 place-items-center rounded-full bg-brand-soft text-brand">
          <Film className="size-5" />
        </span>
        <h4 className="text-sm font-semibold">Make this video with your own agent</h4>
        <p className="max-w-xs text-xs leading-relaxed text-muted-foreground">Connect the video model you use, and Orbio hands it the post, the verified quotes and your style.</p>
      </div>
      <Button size="sm" className="h-auto min-h-9 whitespace-normal" onClick={() => toast.message("Custom video agents are coming soon")}>
        <Plus /> Add your custom agent to make this video for you
      </Button>
      <ul className="flex flex-wrap justify-center gap-1.5" aria-label="Video models">
        {VIDEO_TOOLS.map((t) => (
          <li key={t.name} className="inline-flex items-center gap-1.5 rounded-full border bg-background py-1 pr-2.5 pl-1 text-xs">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`https://www.google.com/s2/favicons?domain=${t.domain}&sz=64`} alt="" width={20} height={20} referrerPolicy="no-referrer" className="size-5 rounded-full bg-muted" />
            {t.name}
          </li>
        ))}
      </ul>
      <span className="rounded-full bg-brand-soft px-2.5 py-0.5 text-xs font-medium text-brand-ink">Coming soon</span>
    </div>
  );
}

type VideoState = { status: "none" | "rendering" | "ready" | "failed" | "unavailable"; error?: string; updatedAt?: number };

// Video status for one combination of style, deck and sound. Each combination is its own file.
function useVideo(runId: string, key: string, query: string, active: boolean) {
  const [state, setState] = useState<{ query: string; s: VideoState } | null>(null);
  const current = state?.query === query ? state.s : null;
  useEffect(() => {
    if (!active) return;
    let stop = false;
    let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      const s: VideoState = await fetch(`/api/video/${runId}/${key}?${query}`).then((r) => r.json()).catch(() => ({ status: "none" }));
      if (stop) return;
      setState({ query, s });
      if (s.status === "rendering") timer = setTimeout(tick, 1500);
    };
    tick();
    return () => {
      stop = true;
      clearTimeout(timer);
    };
  }, [runId, key, query, active, current?.status === "rendering"]); // eslint-disable-line react-hooks/exhaustive-deps
  const start = async () => {
    setState({ query, s: { status: "rendering" } });
    const s = await fetch(`/api/video/${runId}/${key}?${query}`, { method: "POST" }).then((r) => r.json());
    setState({ query, s: s.error ? { status: "failed", error: s.error } : s });
  };
  return { state: current, start };
}

const same = (a: MediaChoice, b: MediaChoice) =>
  a.kind === b.kind &&
  (a.theme ?? "clean") === (b.theme ?? "clean") &&
  (["quote", "proof", "fix", "comment"].includes(a.kind) ? (a.size ?? "landscape") === (b.size ?? "landscape") : true) &&
  (a.kind === "carousel" || a.kind === "video" ? (a.deck ?? "story") === (b.deck ?? "story") : true) &&
  (a.kind === "video" ? (a.sound ?? "none") === (b.sound ?? "none") : true);

export function MediaPanel({ run, post, onPostChange }: { run: Run; post: Post; onPostChange: (p: Post) => void }) {
  const chosen: MediaChoice = post.media ?? { kind: "quote" };
  const [tab, setTab] = useState<Tab>(chosen.kind === "carousel" ? "carousel" : chosen.kind === "video" ? "video" : "image");
  const [layout, setLayout] = useState<ImageLayout>(IMAGE_LAYOUTS.includes(chosen.kind as ImageLayout) ? (chosen.kind as ImageLayout) : "quote");
  const [size, setSize] = useState<Size>(chosen.size ?? "landscape");
  const [theme, setTheme] = useState<Theme>(chosen.theme ?? "clean");
  const [deck, setDeck] = useState<Deck>(chosen.deck ?? "story");
  const [sound, setSound] = useState<Sound>(chosen.sound ?? "none");
  const [saving, setSaving] = useState(false);

  const current: MediaChoice =
    tab === "image" ? { kind: layout, size, theme } : tab === "carousel" ? { kind: "carousel", theme, deck } : { kind: "video", theme, deck, sound };
  const query = mediaQuery(current);
  const key = postKey(post);
  const video = useVideo(run.id, key, query, tab === "video");
  const base = `/api/visual/${run.id}/${key}`;
  const [view, setView] = useState<{ items: LightboxItem[]; index: number } | null>(null);
  const quotes = (run.clusters?.find((c) => c.id === run.stories?.find((s) => s.id === post.storyId)?.clusterId)?.quotes ?? []).filter((q) => q.verified).length;
  const slides = deck === "voices" ? 2 + Math.min(5, quotes) : deck === "breakdown" ? 5 : 3 + Math.min(3, quotes);
  const file = `orbio-${run.id}-${key.toLowerCase()}`;
  const isChosen = same(chosen, current);
  const slideItems: LightboxItem[] = Array.from({ length: slides }, (_, i) => ({
    kind: "image",
    src: `${base}?kind=slide&n=${i}&size=portrait&theme=${theme}&deck=${deck}`,
    alt: `Slide ${i + 1} of ${slides}`,
  }));
  const canChoose = tab !== "video" || video.state?.status === "ready";

  async function choose() {
    setSaving(true);
    try {
      const res = await fetch(`/api/runs/${run.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ postId: key, media: current }),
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

  return (
    <section aria-label="Media" className="grid min-w-0 grid-cols-1 gap-4">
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
            <Button size="xs" variant="outline" onClick={choose} disabled={saving || !canChoose} title={canChoose ? undefined : "Make the video first"}>
              {saving ? <Loader2 className="animate-spin" /> : <Check />} Use with post
            </Button>
          ))}
      </div>

      {tab !== "video" && (
        <Row label="Style">
          <Choices<Theme>
            label="Style"
            value={theme}
            onChange={setTheme}
            options={(Object.keys(THEMES) as Theme[]).map((v) => ({ v, label: <><Swatch theme={v} /> {THEMES[v].label}</> }))}
          />
        </Row>
      )}

      {tab === "image" && (
        <>
          <Row label="Layout">
            <Choices<ImageLayout> label="Layout" value={layout} onChange={setLayout} options={IMAGE_LAYOUTS.map((v) => ({ v, label: LAYOUTS[v].label, title: LAYOUTS[v].blurb }))} />
          </Row>
          <Row label="Size">
            <Seg label="Size" value={size} onChange={setSize} options={(Object.keys(SIZE_LABEL) as Size[]).map((v) => ({ v, label: SIZE_LABEL[v] }))} />
          </Row>
          <button
            type="button"
            onClick={() =>
              setView({
                items: [
                  {
                    kind: "image",
                    src: `${base}?kind=${layout}&size=${size}&theme=${theme}&v=${post.editedAt ?? 0}`,
                    alt: `${LAYOUTS[layout].label} image`,
                    download: `${base}?kind=${layout}&size=${size}&theme=${theme}`,
                  },
                ],
                index: 0,
              })
            }
            aria-label="View the image full screen"
            className={cn(
              "group relative block w-full overflow-hidden rounded-xl border bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
              ASPECT[size],
              size !== "landscape" && "mx-auto max-w-[320px]",
            )}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={`${layout}-${size}-${theme}`}
              src={`${base}?kind=${layout}&size=${size}&theme=${theme}&v=${post.editedAt ?? 0}`}
              alt={`${LAYOUTS[layout].label} image in the ${THEMES[theme].label} style, ${SIZE_LABEL[size]}`}
              loading="lazy"
              className="size-full object-cover"
            />
            <ExpandHint />
          </button>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
            <span>{LAYOUTS[layout].blurb}</span>
            <a href={`${base}?kind=${layout}&size=${size}&theme=${theme}`} download={`${file}-${layout}-${theme}-${SIZE_LABEL[size].replace(":", "x")}.png`} className="inline-flex items-center gap-1 hover:text-foreground">
              <Download className="size-3.5" /> Download PNG
            </a>
          </div>
        </>
      )}

      {tab === "carousel" && (
        <>
          <Row label="Slides">
            <Choices<Deck> label="Slides" value={deck} onChange={setDeck} options={(Object.keys(DECKS) as Deck[]).map((v) => ({ v, label: DECKS[v].label, title: DECKS[v].blurb }))} />
          </Row>
          <p className="text-xs text-muted-foreground">
            {slides} slides: {DECKS[deck].blurb.toLowerCase()}. LinkedIn shows it as a swipeable post; X gets the first 4.
          </p>
          <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1">
            {slideItems.map((it, i) => (
              <button
                key={it.src}
                type="button"
                onClick={() => setView({ items: slideItems, index: i })}
                aria-label={`View slide ${i + 1} of ${slides} full screen`}
                className="group relative aspect-[4/5] w-36 shrink-0 snap-start overflow-hidden rounded-lg border bg-muted focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={it.src} alt={it.alt} loading="lazy" className="size-full object-cover" />
                <ExpandHint small />
              </button>
            ))}
          </div>
          <a href={`/api/carousel/${run.id}/${key}?theme=${theme}&deck=${deck}`} className="inline-flex items-center gap-1 justify-self-start text-xs text-muted-foreground hover:text-foreground">
            <FileText className="size-3.5" /> Download PDF for LinkedIn
          </a>
        </>
      )}

      {tab === "video" && (
        <>
          <VideoAgents />
          <details className="group rounded-xl border" open={chosen.kind === "video" || undefined}>
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 px-4 text-sm [&::-webkit-details-marker]:hidden">
              <span>
                <span className="font-medium">Quick slideshow</span>
                <span className="text-muted-foreground"> · built in, while agents are on the way</span>
              </span>
              <ChevronDown className="size-4 shrink-0 text-muted-foreground transition-transform group-open:rotate-180" />
            </summary>
            <div className="grid gap-4 border-t p-4">
            <Row label="Style">
              <Choices<Theme>
                label="Style"
                value={theme}
                onChange={setTheme}
                options={(Object.keys(THEMES) as Theme[]).map((v) => ({ v, label: <><Swatch theme={v} /> {THEMES[v].label}</> }))}
              />
            </Row>
              <Row label="Slides">
                <Choices<Deck> label="Slides" value={deck} onChange={setDeck} options={(Object.keys(DECKS) as Deck[]).map((v) => ({ v, label: DECKS[v].label, title: DECKS[v].blurb }))} />
              </Row>
              <Row label="Sound">
                <SoundPicker value={sound} onChange={setSound} />
              </Row>
              {!video.state ? (
                <div className="aspect-[4/5] w-full max-w-[320px] justify-self-center rounded-xl border bg-muted" />
              ) : video.state.status === "ready" ? (
                <>
                  <video
                    key={`${query}-${video.state.updatedAt}`}
                    src={`/api/video/${run.id}/${key}?file=1&${query}&v=${video.state.updatedAt}`}
                    controls
                    playsInline
                    muted={sound === "none"}
                    className="aspect-[4/5] w-full max-w-[320px] justify-self-center rounded-xl border bg-black"
                  />
                  <div className="flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                    <button
                      type="button"
                      onClick={() =>
                        setView({ items: [{ kind: "video", src: `/api/video/${run.id}/${key}?file=1&${query}&v=${video.state!.status === "ready" ? video.state!.updatedAt : 0}`, alt: "Slideshow video" }], index: 0 })
                      }
                      className="inline-flex items-center gap-1 hover:text-foreground"
                    >
                      <Expand className="size-3.5" /> Full screen
                    </button>
                    <a href={`/api/video/${run.id}/${key}?file=1&download=1&${query}`} className="inline-flex items-center gap-1 hover:text-foreground">
                      <Download className="size-3.5" /> Download MP4
                    </a>
                    <button type="button" onClick={video.start} className="inline-flex items-center gap-1 hover:text-foreground">
                      <RotateCw className="size-3.5" /> Render again
                    </button>
                  </div>
                </>
              ) : (
                <div className="grid aspect-[4/5] w-full max-w-[320px] place-items-center justify-self-center rounded-xl border border-dashed p-6 text-center">
                  {video.state.status === "unavailable" ? (
                    <div className="grid justify-items-center gap-2">
                      <Film className="size-6 text-muted-foreground" />
                      <p className="text-sm font-medium">Runs on your own machine</p>
                      <p className="text-xs text-muted-foreground">The quick slideshow needs ffmpeg, so it isn&apos;t available in this hosted version. The carousel PDF works everywhere.</p>
                    </div>
                  ) : video.state.status === "rendering" ? (
                    <div className="grid justify-items-center gap-3" role="status">
                      <div className="grid grid-cols-6 gap-1" aria-hidden>
                        {Array.from({ length: 12 }, (_, i) => (
                          <span key={i} className="size-1.5 animate-dot rounded-full bg-brand" style={{ animationDelay: `${(i % 6) * 110 + Math.floor(i / 6) * 70}ms` }} />
                        ))}
                      </div>
                      <p className="text-sm font-medium">Rendering the video</p>
                      <p className="text-xs text-muted-foreground">Usually under 30 seconds</p>
                    </div>
                  ) : (
                    <div className="grid justify-items-center gap-3">
                      <Film className="size-6 text-brand" />
                      <p className="text-sm font-medium">A video under 30 seconds</p>
                      <p className="text-xs text-muted-foreground">
                        {DECKS[deck].label} slides in the {THEMES[theme].label} style, {sound === "none" ? "without sound" : `with the ${SOUNDS[sound].label} soundtrack`}. Rendered on this machine.
                      </p>
                      {video.state.status === "failed" && <p className="text-xs text-destructive">{video.state.error}</p>}
                      <Button size="sm" onClick={video.start}>
                        <Film /> {video.state.status === "failed" ? "Try again" : "Make video"}
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </details>
        </>
      )}
      <Lightbox items={view?.items ?? []} index={view ? view.index : null} onIndex={(i) => setView(i === null || !view ? null : { ...view, index: i })} title="Full screen view" />
    </section>
  );
}
