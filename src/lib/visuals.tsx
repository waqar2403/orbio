import { ImageResponse } from "next/og";
import { BRAND_ICONS } from "./brand-icons";
import { cleanQuote, hostname, tidy } from "./format";
import { DECKS, findPost, LAYOUTS, PLATFORM_LABEL, THEMES, type Deck, type ImageLayout, type Platform, type Run, type Theme } from "./types";

// Every visual is drawn from the run's own verified data: no stock art, no invented claims.

export type VisualKind = ImageLayout;
export type VisualSize = "landscape" | "square" | "portrait";
export const SIZES: Record<VisualSize, { w: number; h: number; label: string }> = {
  landscape: { w: 1200, h: 675, label: "16:9" },
  square: { w: 1080, h: 1080, label: "1:1" },
  portrait: { w: 1080, h: 1350, label: "4:5" },
};

export const isTheme = (v: unknown): v is Theme => typeof v === "string" && v in THEMES;
export const isDeck = (v: unknown): v is Deck => typeof v === "string" && v in DECKS;
export const isLayout = (v: unknown): v is ImageLayout => typeof v === "string" && v in LAYOUTS;

// Signature lines on the media. Kept here so the wording stays the same everywhere.
export const PROOF_SIGNATURE = "Checked with Orbio";
export const CLOSING_LINE = "Real quotes from public posts, checked word for word against the source.";

// ---------- styles: one set of tokens per template ----------

type Tokens = {
  bg: string;
  ink: string;
  muted: string;
  body: string; // longer text, a step softer than ink
  accent: string;
  soft: string; // pill and panel fill
  dotOff: string;
  field: string;
  serif: boolean; // editorial headlines
  logoInk: string; // colour for the near-black X and GitHub logos
  logoChip: boolean; // put logos on a white chip so brand colours read on a coloured background
  mark: [string, string]; // Orbio mark: tile, dots
  card: string;
  cardBorder: string;
  close: { bg: string; ink: string; muted: string; mark: [string, string] }; // the closing slide
};

const T: Record<Theme, Tokens> = {
  clean: {
    bg: "#ffffff",
    ink: "#030712",
    muted: "#6b7280",
    body: "#374151",
    accent: "#2563eb",
    soft: "#eff5ff",
    dotOff: "#e5e7eb",
    field: "#2563eb",
    serif: false,
    logoInk: "#030712",
    logoChip: false,
    mark: ["#2563eb", "#ffffff"],
    card: "#ffffff",
    cardBorder: "#e5e7eb",
    close: { bg: "#2563eb", ink: "#ffffff", muted: "rgba(255,255,255,0.78)", mark: ["#ffffff", "#2563eb"] },
  },
  ink: {
    bg: "#050a1a",
    ink: "#f8fafc",
    muted: "#94a3b8",
    body: "#cbd5e1",
    accent: "#60a5fa",
    soft: "rgba(96,165,250,0.14)",
    dotOff: "rgba(148,163,184,0.2)",
    field: "#60a5fa",
    serif: false,
    logoInk: "#f8fafc",
    logoChip: false,
    mark: ["#2563eb", "#ffffff"],
    card: "#0b1328",
    cardBorder: "rgba(148,163,184,0.28)",
    close: { bg: "#2563eb", ink: "#ffffff", muted: "rgba(255,255,255,0.78)", mark: ["#ffffff", "#2563eb"] },
  },
  blue: {
    bg: "#2563eb",
    ink: "#ffffff",
    muted: "rgba(255,255,255,0.78)",
    body: "rgba(255,255,255,0.9)",
    accent: "#ffffff",
    soft: "rgba(255,255,255,0.14)",
    dotOff: "rgba(255,255,255,0.22)",
    field: "#ffffff",
    serif: false,
    logoInk: "#030712",
    logoChip: true,
    mark: ["#ffffff", "#2563eb"],
    card: "rgba(255,255,255,0.1)",
    cardBorder: "rgba(255,255,255,0.3)",
    close: { bg: "#050a1a", ink: "#ffffff", muted: "#94a3b8", mark: ["#2563eb", "#ffffff"] },
  },
  paper: {
    bg: "#f7f4ec",
    ink: "#1c1917",
    muted: "#78716c",
    body: "#44403c",
    accent: "#1d4ed8",
    soft: "#e8eefc",
    dotOff: "#e7e2d6",
    field: "#1d4ed8",
    serif: true,
    logoInk: "#1c1917",
    logoChip: false,
    mark: ["#1d4ed8", "#ffffff"],
    card: "#fffdf8",
    cardBorder: "#e2dccd",
    close: { bg: "#1c1917", ink: "#f7f4ec", muted: "#a8a29e", mark: ["#1d4ed8", "#ffffff"] },
  },
};

// Headline type: Rethink Sans bold, or Instrument Serif for the Paper template.
const head = (t: Tokens, size: number) =>
  t.serif
    ? { fontFamily: "Serif", fontWeight: 400, fontSize: Math.round(size * 1.12), letterSpacing: -0.5, lineHeight: 1.05 }
    : { fontFamily: "Rethink", fontWeight: 700, fontSize: size, letterSpacing: -Math.max(1, size / 45), lineHeight: 1.1 };

export type StoryData = {
  product: string;
  domain: string;
  headline: string;
  pain: string;
  situation: string;
  tried: string;
  broke: string;
  resolution: string;
  people: number;
  platforms: Platform[];
  quotes: { text: string; platform: Platform; source: string }[];
  cardQuote?: { text: string; platform?: Platform; source: string };
  logo?: string; // the product's own icon as a data URL, when its site has one
};

// The product's real icon, from Google's favicon service. Cached per domain; missing icons fall back to the Orbio mark.
const logos = new Map<string, Promise<string | undefined>>();
export function productLogo(domain: string) {
  if (!logos.has(domain)) {
    logos.set(
      domain,
      fetch(`https://www.google.com/s2/favicons?domain=${encodeURIComponent(domain)}&sz=128`, { signal: AbortSignal.timeout(4000) })
        .then(async (res) => {
          const type = (res.headers.get("content-type") ?? "").split(";")[0];
          if (!res.ok || (type !== "image/png" && type !== "image/jpeg")) return undefined;
          const buf = Buffer.from(await res.arrayBuffer());
          // Google answers with a 16px globe PNG when it has nothing better; skip anything that small.
          const big = type === "image/jpeg" ? buf.length > 1000 : buf.length > 24 && buf.readUInt32BE(16) >= 32;
          return big ? `data:${type};base64,${buf.toString("base64")}` : undefined;
        })
        .catch(() => undefined),
    );
  }
  return logos.get(domain)!;
}
const withLogo = async (d: StoryData) => (d.logo !== undefined ? d : { ...d, logo: await productLogo(d.domain) });

// The product's icon, or the Orbio mark when there isn't one.
function AppLogo({ d, size, t }: { d: StoryData; size: number; t: Tokens }) {
  // eslint-disable-next-line @next/next/no-img-element
  if (d.logo) return <img src={d.logo} width={size} height={size} alt="" style={{ borderRadius: Math.round(size * 0.22) }} />;
  return <Mark size={size} colors={t.mark} />;
}

// The footer's product line: icon and domain.
function Site({ d, w }: { d: StoryData; w: number }) {
  const size = Math.round(w * 0.024);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: Math.round(size * 0.45) }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {d.logo && <img src={d.logo} width={size} height={size} alt="" style={{ borderRadius: Math.round(size * 0.22) }} />}
      <span>{d.domain}</span>
    </div>
  );
}

// Everything a visual needs for one post. `key` is the post's id (P1) or, on older runs, its story id.
export function storyData(run: Run, key: string): StoryData | null {
  const post = findPost(run, key);
  const story = post && run.stories?.find((s) => s.id === post.storyId);
  if (!post || !story) return null;
  const cluster = run.clusters?.find((c) => c.id === story.clusterId);
  const ev = new Map((run.evidence ?? []).map((e) => [e.id, e]));
  const quotes = (cluster?.quotes ?? [])
    .filter((q) => q.verified && ev.has(q.evidenceId))
    .map((q) => {
      const e = ev.get(q.evidenceId)!;
      const source = e.platform === "web" ? `From ${hostname(e.url)}` : e.author ? `${e.author} on ${PLATFORM_LABEL[e.platform]}` : `Posted on ${PLATFORM_LABEL[e.platform]}`;
      return { text: cleanQuote(q.quote), platform: e.platform, source };
    })
    // Short, punchy quotes read best on a slide.
    .sort((a, b) => Math.abs(a.text.length - 140) - Math.abs(b.text.length - 140));
  const cq = post.cardQuote ? cleanQuote(post.cardQuote) : "";
  const cqMatch = quotes.find((q) => q.text === cq);
  if (cqMatch) {
    quotes.splice(quotes.indexOf(cqMatch), 1);
    quotes.unshift(cqMatch);
  }
  return {
    product: run.brief?.name ?? hostname(run.input.productUrl),
    domain: hostname(run.input.productUrl),
    headline: post.cardHeadline,
    pain: cluster ? tidy(cluster.pain) : post.cardHeadline,
    situation: tidy(story.situation),
    tried: tidy(story.tried),
    broke: tidy(story.broke),
    resolution: tidy(story.resolution),
    people: cluster?.people ?? 0,
    platforms: [...new Set(quotes.map((q) => q.platform))],
    quotes,
    cardQuote: cq ? { text: cq, platform: cqMatch?.platform, source: post.cardQuoteSource } : quotes[0],
  };
}

// ---------- fonts: loaded once from Google Fonts, falling back to the default ----------

type Font = { name: string; data: ArrayBuffer; weight: 400 | 500 | 700; style: "normal" };
let fontsPromise: Promise<Font[]> | null = null;

async function loadFont(family: string, weight: 400 | 500 | 700, name: string): Promise<Font | null> {
  try {
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=${family}:wght@${weight}`, { signal: AbortSignal.timeout(8000) })).text();
    const url = css.match(/src: url\(([^)]+)\) format\('truetype'\)/)?.[1];
    if (!url) return null;
    const data = await (await fetch(url, { signal: AbortSignal.timeout(8000) })).arrayBuffer();
    return { name, data, weight, style: "normal" };
  } catch {
    return null;
  }
}

function fonts() {
  fontsPromise ??= Promise.all([loadFont("Rethink+Sans", 500, "Rethink"), loadFont("Rethink+Sans", 700, "Rethink"), loadFont("Instrument+Serif", 400, "Serif")]).then((f) => {
    const ok = f.filter((x): x is Font => !!x);
    if (ok.length < 3) fontsPromise = null; // try again next time
    return ok;
  });
  return fontsPromise;
}

// ---------- building blocks ----------

const GLYPHS: Record<string, string[]> = {
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00010", "00100", "01000", "11111"],
  "3": ["11111", "00010", "00100", "00010", "00001", "10001", "01110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["00110", "01000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00010", "01100"],
};

// A number drawn as a dot matrix, Orbio's signature look.
function DotNumber({ value, dot = 14, on, off }: { value: number; dot?: number; on: string; off: string }) {
  const digits = String(value).split("");
  const gap = dot * 0.45;
  const cell = dot + gap;
  const w = digits.length * 5 * cell + (digits.length - 1) * cell;
  const h = 7 * cell;
  const circles: React.ReactNode[] = [];
  digits.forEach((d, di) =>
    (GLYPHS[d] ?? GLYPHS["0"]).forEach((row, y) =>
      row.split("").forEach((bit, x) => {
        const cx = di * 6 * cell + x * cell + dot / 2;
        const cy = y * cell + dot / 2;
        circles.push(<circle key={`${di}-${x}-${y}`} cx={cx} cy={cy} r={dot / 2} fill={bit === "1" ? on : off} />);
      }),
    ),
  );
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      {circles}
    </svg>
  );
}

function Logo({ p, size, t }: { p: Platform; size: number; t: Tokens }) {
  const icon = BRAND_ICONS[p];
  const dark = p === "x" || p === "indiehackers" || p === "github";
  const svg = (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={dark ? (t.logoChip ? "#030712" : t.logoInk) : icon.hex}>
      <path d={icon.path} />
    </svg>
  );
  if (!t.logoChip) return svg;
  const box = Math.round(size * 1.6);
  return <div style={{ display: "flex", width: box, height: box, borderRadius: box, background: "#ffffff", alignItems: "center", justifyContent: "center" }}>{svg}</div>;
}

function QuoteMark({ size, color }: { size: number; color: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} style={{ marginBottom: size * 0.4, transform: "rotate(180deg)" }}>
      <path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z" />
      <path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z" />
    </svg>
  );
}

// The Orbio mark: a dotted orbit, used as a small footer signature.
function Mark({ size = 28, colors, gap = true }: { size?: number; colors: [string, string]; gap?: boolean }) {
  const [tile, dot] = colors;
  const dots: React.ReactNode[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    dots.push(<circle key={i} cx={12 + Math.cos(a) * 8} cy={12 + Math.sin(a) * 8} r={1.6} fill={dot} opacity={i < 5 ? 1 : 0.45} />);
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={gap ? { marginRight: Math.round(size * 0.4) } : undefined}>
      <rect width="24" height="24" rx="6" fill={tile} />
      {dots}
      <circle cx="12" cy="12" r="2.4" fill={dot} />
    </svg>
  );
}

// Faint dot field in a corner, like the app's texture.
function DotField({ color }: { color: string }) {
  const cols = 14;
  const rows = 10;
  const circles: React.ReactNode[] = [];
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const fade = Math.max(0, 1 - Math.hypot(cols - x, y) / 13);
      if (fade > 0.05) circles.push(<circle key={`${x}-${y}`} cx={x * 22 + 4} cy={y * 22 + 4} r={2.4} fill={color} opacity={fade * 0.35} />);
    }
  return (
    <svg width={cols * 22} height={rows * 22} style={{ position: "absolute", top: 0, right: 0 }} viewBox={`0 0 ${cols * 22} ${rows * 22}`}>
      {circles}
    </svg>
  );
}

function Frame({ t, w, h, children, left, right }: { t: Tokens; w: number; h: number; children: React.ReactNode; left: React.ReactNode; right: React.ReactNode }) {
  const pad = Math.round(w * 0.065);
  return (
    <div style={{ width: w, height: h, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: pad, background: t.bg, color: t.ink, fontFamily: "Rethink", position: "relative" }}>
      <DotField color={t.field} />
      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>{children}</div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: Math.round(w * 0.022), color: t.muted }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>{left}</div>
        <div style={{ display: "flex", alignItems: "center" }}>{right}</div>
      </div>
    </div>
  );
}

// Shrink type for long text so it never overflows.
const fit = (text: string, base: number, w: number) => {
  const scale = w / 1200;
  const len = text.length;
  const f = len < 80 ? 1 : len < 140 ? 0.86 : len < 220 ? 0.74 : len < 320 ? 0.62 : 0.54;
  return Math.round(base * f * scale);
};

function Label({ t, w, children, mb }: { t: Tokens; w: number; children: React.ReactNode; mb?: number }) {
  return <div style={{ display: "flex", fontSize: Math.round(w * 0.022), color: t.accent, fontWeight: 700, letterSpacing: 0.2, marginBottom: mb ?? Math.round(w * 0.022) }}>{children}</div>;
}

const sourceLine = (d: StoryData) => (d.people > 1 ? `${d.people} people raised this` : d.product);

// ---------- single images ----------

function QuoteVisual({ d, w, h, t }: { d: StoryData; w: number; h: number; t: Tokens }) {
  const q = d.cardQuote;
  return (
    <Frame t={t} w={w} h={h} left={sourceLine(d)} right={<Site d={d} w={w} />}>
      <Label t={t} w={w} mb={Math.round(h * 0.03)}>{d.product}</Label>
      <div style={{ display: "flex", ...head(t, fit(d.headline, 60, w)) }}>{d.headline}</div>
      {q && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14, borderLeft: `6px solid ${t.accent}`, paddingLeft: 28, marginTop: Math.round(h * 0.05) }}>
          <div style={{ display: "flex", fontSize: fit(q.text, 34, w), lineHeight: 1.35, fontWeight: 500, color: t.body }}>&ldquo;{q.text}&rdquo;</div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: Math.round(w * 0.019), color: t.muted }}>
            {q.platform && <Logo p={q.platform} size={Math.round(w * 0.02)} t={t} />}
            {q.source}
          </div>
        </div>
      )}
    </Frame>
  );
}

function ProofVisual({ d, w, h, t }: { d: StoryData; w: number; h: number; t: Tokens }) {
  const n = Math.max(d.people, 1);
  return (
    <Frame
      t={t}
      w={w}
      h={h}
      left={
        <>
          <Mark size={Math.round(w * 0.026)} colors={t.mark} />
          <span>{PROOF_SIGNATURE}</span>
        </>
      }
      right={<Site d={d} w={w} />}
    >
      <DotNumber value={n} dot={Math.round(w * 0.016)} on={t.accent} off={t.dotOff} />
      <div style={{ display: "flex", fontSize: Math.round(w * 0.03), color: t.muted, marginTop: Math.round(h * 0.03), fontWeight: 500 }}>
        {n === 1 ? "person described this problem" : "people described this problem, in their own words"}
      </div>
      <div style={{ display: "flex", marginTop: Math.round(h * 0.04), ...head(t, fit(d.pain, 56, w)) }}>{d.pain}</div>
      <div style={{ display: "flex", flexWrap: "wrap", gap: 14, marginTop: Math.round(h * 0.05), alignItems: "center" }}>
        {d.platforms.map((p) => (
          <div key={p} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 18px", borderRadius: 999, background: t.soft, fontSize: Math.round(w * 0.018) }}>
            <Logo p={p} size={Math.round(w * 0.02)} t={t} /> {PLATFORM_LABEL[p]}
          </div>
        ))}
      </div>
    </Frame>
  );
}

// The pain next to the fix: side by side on 16:9, stacked on 1:1 and 4:5.
function FixVisual({ d, w, h, t }: { d: StoryData; w: number; h: number; t: Tokens }) {
  const wide = w / h > 1.3;
  const gap = Math.round(w * (wide ? 0.03 : 0.035));
  const panel = (label: string, text: string, filled: boolean) => (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        justifyContent: "center",
        flex: 1,
        padding: Math.round(w * 0.04),
        borderRadius: Math.round(w * 0.022),
        background: filled ? t.soft : "transparent",
        border: `2px solid ${filled ? "transparent" : t.cardBorder}`,
      }}
    >
      <Label t={t} w={w}>{label}</Label>
      <div style={{ display: "flex", ...head(t, fit(text, wide ? 40 : 56, w)) }}>{text}</div>
    </div>
  );
  return (
    <Frame t={t} w={w} h={h} left={sourceLine(d)} right={<Site d={d} w={w} />}>
      <div style={{ display: "flex", flexDirection: wide ? "row" : "column", gap, flex: 1, marginBottom: Math.round(h * 0.04) }}>
        {panel("The problem", d.pain, false)}
        {panel(`How ${d.product} fixes it`, d.headline, true)}
      </div>
    </Frame>
  );
}

// One quote as a plain comment card, with where it was posted. No made-up avatars or counts.
function CommentVisual({ d, w, h, t }: { d: StoryData; w: number; h: number; t: Tokens }) {
  const q = d.cardQuote ?? d.quotes[0];
  const text = q?.text ?? d.pain;
  return (
    <Frame t={t} w={w} h={h} left={sourceLine(d)} right={<Site d={d} w={w} />}>
      <Label t={t} w={w} mb={Math.round(h * 0.035)}>{d.headline}</Label>
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          gap: Math.round(h * 0.03),
          padding: Math.round(w * 0.04),
          borderRadius: Math.round(w * 0.025),
          background: t.card,
          border: `2px solid ${t.cardBorder}`,
          boxShadow: t.bg === "#ffffff" ? "0 12px 40px rgba(3,7,18,0.08)" : "none",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: Math.round(w * 0.022) }}>
          {q?.platform && <Logo p={q.platform} size={Math.round(w * 0.03)} t={t} />}
          <span style={{ display: "flex", color: t.ink, fontWeight: 700 }}>{q?.source ?? d.product}</span>
        </div>
        <div style={{ display: "flex", fontSize: fit(text, w / h > 1.3 ? 44 : 62, w), lineHeight: 1.35, fontWeight: 500, color: t.ink }}>{text}</div>
        <div style={{ display: "flex", fontSize: Math.round(w * 0.018), color: t.muted }}>Quoted word for word from a public post</div>
      </div>
    </Frame>
  );
}

// ---------- carousel slides (4:5), also the frames of the video ----------

type Quote = StoryData["quotes"][number];
type SlideSpec =
  | { type: "cover"; label: string; text: string }
  | { type: "quote"; q: Quote }
  | { type: "step"; label: string; text: string; quote?: Quote }
  | { type: "fix" }
  | { type: "close" };

function slidesFor(d: StoryData, deck: Deck): SlideSpec[] {
  const cover: SlideSpec = { type: "cover", label: "A problem real people keep describing", text: d.pain };
  if (deck === "voices") return [{ ...cover, label: "In their own words" }, ...d.quotes.slice(0, 5).map((q) => ({ type: "quote" as const, q })), { type: "close" }];
  if (deck === "breakdown")
    return [cover, { type: "step", label: "What they tried", text: d.tried }, { type: "step", label: "What broke", text: d.broke, quote: d.quotes[0] }, { type: "fix" }, { type: "close" }];
  return [cover, ...d.quotes.slice(0, 3).map((q) => ({ type: "quote" as const, q })), { type: "fix" }, { type: "close" }];
}

export function slideCount(d: StoryData, deck: Deck = "story") {
  return slidesFor(d, deck).length;
}

// How long each slide stays on screen in the video: long text stays longer.
export function slideSeconds(d: StoryData, deck: Deck = "story") {
  return slidesFor(d, deck).map((s) => {
    if (s.type === "cover") return 3.5;
    if (s.type === "quote") return Math.min(6, 3 + s.q.text.length / 45);
    if (s.type === "step") return Math.min(6, 3 + (s.text.length + (s.quote?.text.length ?? 0)) / 55);
    if (s.type === "fix") return 4.5;
    return 2.5;
  });
}

function Dots({ i, n, w, t }: { i: number; n: number; w: number; t: Tokens }) {
  const s = Math.round(w * 0.009);
  return (
    <div style={{ display: "flex", gap: s }}>
      {Array.from({ length: n }, (_, k) => (
        <div key={k} style={{ display: "flex", width: k === i ? s * 3 : s, height: s, borderRadius: s, background: k === i ? t.accent : t.dotOff }} />
      ))}
    </div>
  );
}

function QuoteFooter({ q, w, t, size }: { q: Quote; w: number; t: Tokens; size: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, fontSize: Math.round(w * size), color: t.muted }}>
      <Logo p={q.platform} size={Math.round(w * (size + 0.006))} t={t} />
      {q.source}
    </div>
  );
}

function Slide({ d, i, w, h, t, deck }: { d: StoryData; i: number; w: number; h: number; t: Tokens; deck: Deck }) {
  const specs = slidesFor(d, deck);
  const s = specs[Math.min(i, specs.length - 1)];
  const left = (
    <>
      <AppLogo d={d} size={Math.round(w * 0.03)} t={t} />
      <span>{d.product}</span>
    </>
  );
  const right = <Dots i={i} n={specs.length} w={w} t={t} />;

  if (s.type === "cover")
    return (
      <Frame t={t} w={w} h={h} left={left} right={right}>
        <Label t={t} w={w} mb={Math.round(h * 0.03)}>{s.label}</Label>
        <div style={{ display: "flex", ...head(t, fit(s.text, 100, w)) }}>{s.text}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 24, marginTop: Math.round(h * 0.06) }}>
          <DotNumber value={Math.max(d.people, 1)} dot={Math.round(w * 0.011)} on={t.accent} off={t.dotOff} />
          <div style={{ display: "flex", fontSize: Math.round(w * 0.03), color: t.muted, fontWeight: 500 }}>people said so. Here is what they wrote.</div>
        </div>
      </Frame>
    );

  if (s.type === "quote")
    return (
      <Frame t={t} w={w} h={h} left={left} right={right}>
        <QuoteMark size={Math.round(w * 0.09)} color={t.accent} />
        <div style={{ display: "flex", fontSize: fit(s.q.text, 86, w), fontWeight: 500, lineHeight: 1.3, letterSpacing: -0.5, ...(t.serif ? { fontFamily: "Serif", fontWeight: 400, lineHeight: 1.2 } : {}) }}>{s.q.text}</div>
        <div style={{ display: "flex", marginTop: Math.round(h * 0.05) }}>
          <QuoteFooter q={s.q} w={w} t={t} size={0.028} />
        </div>
      </Frame>
    );

  if (s.type === "step")
    return (
      <Frame t={t} w={w} h={h} left={left} right={right}>
        <Label t={t} w={w} mb={Math.round(h * 0.03)}>{s.label}</Label>
        <div style={{ display: "flex", ...head(t, fit(s.text, 76, w)) }}>{s.text}</div>
        {s.quote && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14, borderLeft: `6px solid ${t.accent}`, paddingLeft: 26, marginTop: Math.round(h * 0.05) }}>
            <div style={{ display: "flex", fontSize: fit(s.quote.text, 40, w), lineHeight: 1.35, fontWeight: 500, color: t.body }}>&ldquo;{s.quote.text}&rdquo;</div>
            <QuoteFooter q={s.quote} w={w} t={t} size={0.024} />
          </div>
        )}
      </Frame>
    );

  if (s.type === "fix")
    return (
      <Frame t={t} w={w} h={h} left={left} right={right}>
        <Label t={t} w={w} mb={Math.round(h * 0.03)}>{`How ${d.product} fixes it`}</Label>
        <div style={{ display: "flex", ...head(t, fit(d.headline, 86, w)) }}>{d.headline}</div>
        <div style={{ display: "flex", fontSize: fit(d.resolution, 52, w), color: t.body, lineHeight: 1.4, marginTop: Math.round(h * 0.04), fontWeight: 500 }}>{d.resolution}</div>
      </Frame>
    );

  const c = t.close;
  return (
    <div style={{ width: w, height: h, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", gap: Math.round(h * 0.035), background: c.bg, color: c.ink, fontFamily: "Rethink", padding: Math.round(w * 0.08) }}>
      {d.logo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={d.logo} width={Math.round(w * 0.12)} height={Math.round(w * 0.12)} alt="" style={{ borderRadius: Math.round(w * 0.028), background: "#fff", padding: Math.round(w * 0.012) }} />
      ) : (
        <Mark size={Math.round(w * 0.1)} colors={c.mark} gap={false} />
      )}
      <div style={{ display: "flex", textAlign: "center", ...head(t, Math.round(w * 0.07)) }}>{d.product}</div>
      <div style={{ display: "flex", fontSize: Math.round(w * 0.04), fontWeight: 500, color: c.muted }}>{d.domain}</div>
      <div style={{ display: "flex", marginTop: Math.round(h * 0.03), fontSize: Math.round(w * 0.024), color: c.muted, textAlign: "center" }}>{CLOSING_LINE}</div>
    </div>
  );
}

// ---------- rendering ----------

export async function renderVisual(data: StoryData, kind: VisualKind, size: VisualSize, theme: Theme = "clean") {
  const d = await withLogo(data);
  const { w, h } = SIZES[size];
  const t = T[theme];
  const props = { d, w, h, t };
  const el = kind === "proof" ? <ProofVisual {...props} /> : kind === "fix" ? <FixVisual {...props} /> : kind === "comment" ? <CommentVisual {...props} /> : <QuoteVisual {...props} />;
  return new ImageResponse(el, { width: w, height: h, fonts: await fonts() });
}

export async function renderSlide(data: StoryData, i: number, size: VisualSize = "portrait", theme: Theme = "clean", deck: Deck = "story") {
  const d = await withLogo(data);
  const { w, h } = SIZES[size];
  return new ImageResponse(<Slide d={d} i={i} w={w} h={h} t={T[theme]} deck={deck} />, { width: w, height: h, fonts: await fonts() });
}
