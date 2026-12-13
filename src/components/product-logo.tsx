"use client";

import { useState } from "react";
import { cn } from "@/lib/utils";

// A product's own icon from Google's favicon service, with its first letter while it loads or if there isn't one.
export function ProductLogo({ domain, name, className }: { domain: string; name: string; className?: string }) {
  const [failed, setFailed] = useState(false);
  return (
    <span className={cn("relative grid size-9 shrink-0 place-items-center overflow-hidden rounded-lg border bg-white text-sm font-semibold text-brand-ink", className)} aria-hidden>
      {name.charAt(0).toUpperCase()}
      {!failed && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=64`}
          alt=""
          className="absolute inset-0 m-auto size-[62%] bg-white object-contain"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      )}
    </span>
  );
}
