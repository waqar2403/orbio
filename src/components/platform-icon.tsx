import { cn } from "@/lib/utils";
import { BRAND_ICONS, type BrandId } from "@/lib/brand-icons";
import { PLATFORM_LABEL, type Platform } from "@/lib/types";

// X and Indie Hackers are near-black: draw them in the text colour so they work everywhere.
const INK = new Set<BrandId>(["x", "indiehackers", "github"]);

export function BrandIcon({ id, className, title }: { id: BrandId; className?: string; title?: string }) {
  const icon = BRAND_ICONS[id];
  return (
    <svg
      viewBox="0 0 24 24"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
      className={cn("size-4 shrink-0", className)}
      fill={INK.has(id) ? "currentColor" : icon.hex}
    >
      <path d={icon.path} />
    </svg>
  );
}

export function PlatformIcon({ platform, className, labelled }: { platform: Platform; className?: string; labelled?: boolean }) {
  return <BrandIcon id={platform} className={className} title={labelled ? PLATFORM_LABEL[platform] : undefined} />;
}

// Overlapping logos for "raised on Reddit, X and HN".
// With max, a long list shows its first icons and a "+N" chip for the rest.
export function PlatformStack({ platforms, className, max }: { platforms: Platform[]; className?: string; max?: number }) {
  const unique = [...new Set(platforms)];
  const shown = max && unique.length > max ? unique.slice(0, max - 1) : unique;
  const rest = unique.length - shown.length;
  return (
    <span className={cn("inline-flex shrink-0 items-center", className)} aria-label={unique.map((p) => PLATFORM_LABEL[p]).join(", ")}>
      {shown.map((p, i) => (
        <span key={p} className={cn("grid size-6 place-items-center rounded-full border bg-background", i > 0 && "-ml-1.5")}>
          <PlatformIcon platform={p} className="size-3.5" />
        </span>
      ))}
      {rest > 0 && (
        <span aria-hidden className="-ml-1.5 grid h-6 min-w-6 place-items-center rounded-full border bg-background px-1 text-[10px] font-medium text-muted-foreground tabular-nums">
          +{rest}
        </span>
      )}
    </span>
  );
}
