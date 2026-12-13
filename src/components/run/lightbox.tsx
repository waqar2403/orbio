"use client";

import { useEffect } from "react";
import { ChevronLeft, ChevronRight, Download, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export type LightboxItem = { kind: "image" | "video"; src: string; alt: string; download?: string };

// Full-screen view for images, carousel slides and videos. Arrow keys move between items, Esc closes.
export function Lightbox({ items, index, onIndex, title }: { items: LightboxItem[]; index: number | null; onIndex: (i: number | null) => void; title: string }) {
  const open = index !== null && !!items[index];
  const item = open ? items[index!] : null;
  const many = items.length > 1;
  const go = (step: number) => index !== null && onIndex((index + step + items.length) % items.length);

  useEffect(() => {
    if (!open || !many) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const button =
    "grid size-11 place-items-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:ring-[3px] focus-visible:ring-white/60 focus-visible:outline-none";

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onIndex(null)}>
      <DialogContent
        showCloseButton={false}
        className="top-0 left-0 grid h-dvh w-full max-w-none translate-x-0 translate-y-0 grid-rows-[auto_minmax(0,1fr)_auto] gap-0 rounded-none bg-[#050a1a]/95 p-0 text-white ring-0 sm:max-w-none data-open:zoom-in-100 data-closed:zoom-out-100"
      >
        <DialogTitle className="sr-only">{title}</DialogTitle>
        <DialogDescription className="sr-only">{many ? "Use the arrow keys to move between items. Press Escape to close." : "Press Escape to close."}</DialogDescription>
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="font-mono text-sm text-white/70 tabular-nums" aria-live="polite">
            {many && index !== null ? `${index + 1} / ${items.length}` : ""}
          </span>
          <div className="flex items-center gap-2">
            {item?.download && (
              <a href={item.download} download className={button} aria-label="Download">
                <Download className="size-4" />
              </a>
            )}
            <button type="button" onClick={() => onIndex(null)} className={button} aria-label="Close full screen">
              <X className="size-5" />
            </button>
          </div>
        </div>
        <div className="relative flex min-h-0 items-center justify-center px-4 sm:px-20">
          {item?.kind === "video" ? (
            <video key={item.src} src={item.src} controls autoPlay playsInline className="max-h-full max-w-full rounded-lg bg-black" />
          ) : item ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={item.src} src={item.src} alt={item.alt} className="max-h-full max-w-full rounded-lg object-contain shadow-2xl" />
          ) : null}
          {many && (
            <>
              <button type="button" onClick={() => go(-1)} className={cn(button, "absolute top-1/2 left-3 -translate-y-1/2 sm:left-6")} aria-label="Previous">
                <ChevronLeft className="size-5" />
              </button>
              <button type="button" onClick={() => go(1)} className={cn(button, "absolute top-1/2 right-3 -translate-y-1/2 sm:right-6")} aria-label="Next">
                <ChevronRight className="size-5" />
              </button>
            </>
          )}
        </div>
        <div className="flex min-h-12 items-center justify-center gap-1.5 px-4 py-4">
          {many &&
            items.map((it, i) => (
              <button
                key={it.src}
                type="button"
                onClick={() => onIndex(i)}
                aria-label={`Show ${i + 1} of ${items.length}`}
                aria-current={i === index || undefined}
                className={cn("h-1.5 rounded-full transition-all", i === index ? "w-6 bg-white" : "w-1.5 bg-white/35 hover:bg-white/60")}
              />
            ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
