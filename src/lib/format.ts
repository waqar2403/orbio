import type { MediaChoice, Net, Run } from "./types";

export const STATUS_LABEL: Record<Run["status"], string> = {
  running: "Running",
  done: "Ready",
  failed: "Failed",
  abstained: "Not enough evidence",
};

export function formatDate(ms: number) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(ms);
}

export function mediaPreview(runId: string, storyId: string, media?: MediaChoice) {
  if (!media) return `/api/card/${runId}/${storyId}`;
  if (media.kind === "video") return `/api/video/${runId}/${storyId}?file=1`;
  const kind = media.kind === "carousel" ? "slide" : media.kind;
  return `/api/visual/${runId}/${storyId}?kind=${kind}&size=${media.size ?? "landscape"}`;
}

export function postHref(runId: string, storyId: string, net: Net) {
  return `/runs/${runId}?network=${net}#post-${storyId}`;
}

export function hostname(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function duration(run: Run) {
  const ends = Object.values(run.steps).map((s) => s.endedAt ?? 0);
  const end = run.status === "running" ? Date.now() : Math.max(run.createdAt, ...ends);
  const s = Math.max(0, Math.round((end - run.createdAt) / 1000));
  return `${Math.floor(s / 60)}m ${String(s % 60).padStart(2, "0")}s`;
}

export function plural(n: number, one: string, many = `${one}s`) {
  return `${n.toLocaleString()} ${n === 1 ? one : many}`;
}

// X counts every link as 23 characters. Posts go out as: text, blank line, link.
export const X_LIMIT = 280;
export const xLength = (text: string) => [...text].length + 2 + 23;

// Model text tidy-up for display: drop inline fact ids like "(F2, F5)" and capitalise.
export function tidy(text: string) {
  const t = text.replace(/\s*\((?:F\d+(?:,\s*)?)+\)/g, "").replace(/\s+([.,;:])/g, "$1").trim();
  return t.charAt(0).toUpperCase() + t.slice(1);
}

// Quotes are shown inside our own quote marks: drop any the source text already has.
export function cleanQuote(q: string) {
  return q.trim().replace(/^["“”'‘’]+|["“”'‘’]+$/g, "").trim();
}
