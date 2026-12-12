"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

// Real output from one Orbio run on Olostep's Answers API, saved as static files in /public/showcase.
const SLIDES = [0, 1, 2, 3, 4, 5].map((n) => `/showcase/slide-${n}.png`);

export type FormatItem = { name: string; line: string };

const REDUCED = "(prefers-reduced-motion: reduce)";

function useReducedMotion() {
  return useSyncExternalStore(
    (onChange) => {
      const m = window.matchMedia(REDUCED);
      m.addEventListener("change", onChange);
      return () => m.removeEventListener("change", onChange);
    },
    () => window.matchMedia(REDUCED).matches,
    () => false,
  );
}

export function Formats({ items }: { items: FormatItem[] }) {
  const [slide, setSlide] = useState(0);
  const video = useRef<HTMLVideoElement>(null);
  const reduced = useReducedMotion();
  const [blocked, setBlocked] = useState(false);
  // Play the sample video on loop, unless the visitor asked for reduced motion.
  useEffect(() => {
    const v = video.current;
    if (!v) return;
    if (reduced) v.pause();
    else v.play().catch(() => setBlocked(true));
  }, [reduced]);
  return (
    <div className="grid gap-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)_minmax(0,1fr)]">
        <Tile label="Video" meta="24 s · 4:5 · made from the slides">
          <video
            ref={video}
            src="/showcase/video-4x5.mp4"
            poster="/showcase/video-poster.jpg"
            muted
            loop
            playsInline
            preload="metadata"
            controls={reduced || blocked}
            aria-label="Sample video made by Orbio from real quotes"
            className="mx-auto aspect-[4/5] w-full max-w-[300px] rounded-2xl border bg-white object-cover shadow-[0_20px_50px_-25px_rgba(3,7,18,0.4)]"
          />
        </Tile>

        <Tile label="Carousel" meta={`Slide ${slide + 1} of ${SLIDES.length} · PDF for LinkedIn`}>
          <div className="grid gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={SLIDES[slide]}
              alt={`Carousel slide ${slide + 1} of ${SLIDES.length}`}
              className="mx-auto aspect-[4/5] w-full max-w-[300px] rounded-2xl border bg-white object-cover shadow-[0_20px_50px_-25px_rgba(3,7,18,0.4)]"
            />
            <div className="flex justify-center gap-1.5" role="tablist" aria-label="Carousel slides">
              {SLIDES.map((src, i) => (
                <button
                  key={src}
                  type="button"
                  role="tab"
                  aria-selected={slide === i}
                  aria-label={`Show slide ${i + 1}`}
                  onClick={() => setSlide(i)}
                  className={cn(
                    "h-2 rounded-full transition-all focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none",
                    slide === i ? "w-6 bg-brand" : "w-2 bg-muted-foreground/30 hover:bg-muted-foreground/50",
                  )}
                />
              ))}
            </div>
          </div>
        </Tile>

        <Tile label="Images" meta="Quote and proof · 16:9, 1:1, 4:5">
          <div className="grid gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/showcase/proof-1x1.png" alt="Proof image: the number of people who raised a problem, drawn as dots" className="mx-auto aspect-square w-full max-w-[260px] rounded-2xl border bg-white object-cover" />
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/showcase/quote-16x9.png" alt="Quote image with a verified quote and its source" className="aspect-[16/9] w-full rounded-2xl border bg-white object-cover" />
          </div>
        </Tile>
      </div>

      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
        {items.map((it) => (
          <li key={it.name} className="rounded-2xl border px-4 py-3.5">
            <div className="text-sm font-medium">{it.name}</div>
            <div className="mt-0.5 text-sm text-muted-foreground">{it.line}</div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Tile({ label, meta, children }: { label: string; meta: string; children: React.ReactNode }) {
  return (
    <article className="grid grid-rows-[auto_minmax(0,1fr)] gap-5 rounded-3xl border bg-muted/40 p-5 sm:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="font-semibold">{label}</h3>
        <span className="text-right text-xs text-muted-foreground">{meta}</span>
      </div>
      <div className="grid content-center">{children}</div>
    </article>
  );
}
