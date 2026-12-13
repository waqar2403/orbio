import { PLATFORM_LABEL, type Evidence, type MediaChoice, type Net, type Run } from "./types";

export const STATUS_LABEL: Record<Run["status"], string> = {
  running: "Running",
  done: "Ready",
  failed: "Failed",
  abstained: "Not enough evidence",
};

export function formatDate(ms: number) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(ms);
}

// The options that change how a piece of media looks, as a query string.
export function mediaQuery(media: MediaChoice) {
  const q = new URLSearchParams({ theme: media.theme ?? "clean" });
  if (media.kind === "carousel" || media.kind === "video") q.set("deck", media.deck ?? "story");
  if (media.kind === "video") q.set("sound", media.sound ?? "none");
  return q.toString();
}

// `key` is the post's id (P1), or its story id on older runs.
export function mediaPreview(runId: string, key: string, media?: MediaChoice) {
  if (!media) return `/api/card/${runId}/${key}`;
  if (media.kind === "video") return `/api/video/${runId}/${key}?file=1&${mediaQuery(media)}`;
  const kind = media.kind === "carousel" ? "slide" : media.kind;
  return `/api/visual/${runId}/${key}?kind=${kind}&size=${media.kind === "carousel" ? "portrait" : (media.size ?? "landscape")}&${mediaQuery(media)}`;
}

export function postHref(runId: string, key: string, net: Net) {
  return `/runs/${runId}?network=${net}#post-${key}`;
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

// Who said it: the author, the site for the user's own sources, or the platform.
export const evidenceSource = (e: Pick<Evidence, "platform" | "author" | "url">) =>
  e.platform === "web" ? hostname(e.url) : (e.author ?? PLATFORM_LABEL[e.platform]);

// How much traction a source has, from what Olostep read: likes and replies on X, comments in a thread read
// in full, or the counts a search snippet shows ("45 comments"). No extra requests.
export type Traction = { total: number; parts: string[] };
const num = (v: string) => {
  const n = parseFloat(v.replace(/,/g, ""));
  return /k$/i.test(v) ? Math.round(n * 1000) : Math.round(n);
};
export function traction(e: Pick<Evidence, "platform" | "engagement" | "text">): Traction | null {
  const parts: [number, string][] = [];
  if (e.engagement) {
    for (const m of e.engagement.matchAll(/([\d.,]+k?)\s+(likes?|reposts?|replies|reply)/gi)) {
      const n = num(m[1]);
      if (n > 0) parts.push([n, m[2].toLowerCase()]);
    }
  } else {
    // Comments in a thread Olostep read in full: one "[username]:" per comment.
    const comments = e.text.match(/(^|\s)\[[\w-]{2,32}\]:/g)?.length ?? 0;
    // Counts a search result shows, like "120 votes" or "45 comments".
    const shown = new Map<string, number>();
    // Same line only, and never a bare year: page labels like "2023\nUpvotes" aren't counts.
    for (const m of e.text.matchAll(/\b([\d.,]+k?)[ \t]+(comments?|replies|answers?|upvotes?|votes?|points|stars|reactions)\b/gi)) {
      if (/^(19|20)\d\d$/.test(m[1])) continue;
      const word = m[2].toLowerCase().replace(/s$/, "").replace(/^repl(y|ie)$/, "reply");
      shown.set(word, Math.max(shown.get(word) ?? 0, num(m[1])));
    }
    const said = shown.get("comment") ?? shown.get("reply") ?? shown.get("answer") ?? 0;
    if (Math.max(comments, said) > 0) parts.push([Math.max(comments, said), shown.has("answer") && !shown.has("comment") ? "answers" : "comments"]);
    const votes = Math.max(shown.get("upvote") ?? 0, shown.get("vote") ?? 0, shown.get("point") ?? 0);
    if (votes > 0) parts.push([votes, shown.has("point") ? "points" : "votes"]);
    if (shown.get("star")) parts.push([shown.get("star")!, "stars"]);
  }
  if (!parts.length) return null;
  return { total: parts.reduce((a, [n]) => a + n, 0), parts: parts.map(([n, w]) => `${compact(n)} ${n === 1 ? w.replace(/ies$/, "y").replace(/s$/, "") : w}`) };
}
// How far a problem reached: the conversations behind its quotes and their combined likes, replies and votes.
export function reach(evidenceIds: string[], ev: Map<string, Evidence>) {
  const sources = [...new Set(evidenceIds)].map((id) => ev.get(id)).filter((e): e is Evidence => !!e);
  return { conversations: sources.length, reactions: sources.reduce((a, e) => a + (traction(e)?.total ?? 0), 0) };
}
export const compact = (n: number) => (n >= 10_000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1).replace(/\.0$/, "")}k` : String(n));

// Orbio's writing has no em or en dashes: a number range reads "2 to 3", anything else becomes a comma.
export const undash = (text: string) =>
  text
    .replace(/(\d)\s*[\u2013\u2014]\s*(\d)/g, "$1 to $2")
    .replace(/\s*[\u2013\u2014]\s*/g, ", ")
    .replace(/,\s*([.,;:!?])/g, "$1")
    .trim();
