import { ImageResponse } from "next/og";
import { BRAND_ICONS } from "./brand-icons";
import { cleanQuote, hostname, tidy } from "./format";
import { PLATFORM_LABEL, type Platform, type Run } from "./types";

// Every visual is drawn from the run's own verified data: no stock art, no invented claims.

export type VisualKind = "quote" | "proof";
export type VisualSize = "landscape" | "square" | "portrait";
export const SIZES: Record<VisualSize, { w: number; h: number; label: string }> = {
  landscape: { w: 1200, h: 675, label: "16:9" },
  square: { w: 1080, h: 1080, label: "1:1" },
  portrait: { w: 1080, h: 1350, label: "4:5" },
};

// Signature lines on the media. Kept here so the wording stays the same everywhere.
export const PROOF_SIGNATURE = "Checked with Orbio";
export const CLOSING_LINE = "Real quotes from public posts, checked word for word against the source.";

const BLUE = "#2563eb";
const INK = "#030712";
const MUTED = "#6b7280";
const SOFT = "#eff5ff";

export type StoryData = {
  product: string;
  domain: string;
  headline: string;
  pain: string;
  resolution: string;
  people: number;
  platforms: Platform[];
  quotes: { text: string; platform: Platform; source: string }[];
  cardQuote?: { text: string; platform?: Platform; source: string };
};

export function storyData(run: Run, storyId: string): StoryData | null {
  const post = run.posts?.find((p) => p.storyId === storyId);
  const story = run.stories?.find((s) => s.id === storyId);
  if (!post || !story) return null;
  const cluster = run.clusters?.find((c) => c.id === story.clusterId);
  const ev = new Map((run.evidence ?? []).map((e) => [e.id, e]));
  const quotes = (cluster?.quotes ?? [])
    .filter((q) => q.verified && ev.has(q.evidenceId))
    .map((q) => {
      const e = ev.get(q.evidenceId)!;
      return { text: cleanQuote(q.quote), platform: e.platform, source: e.author ? `${e.author} on ${PLATFORM_LABEL[e.platform]}` : `Posted on ${PLATFORM_LABEL[e.platform]}` };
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
    resolution: tidy(story.resolution),
    people: cluster?.people ?? 0,
    platforms: [...new Set(quotes.map((q) => q.platform))],
    quotes,
    cardQuote: cq ? { text: cq, platform: cqMatch?.platform, source: post.cardQuoteSource } : quotes[0],
  };
}

// ---------- fonts: Rethink Sans, loaded once from Google Fonts, falling back to the default ----------

type Font = { name: string; data: ArrayBuffer; weight: 500 | 700; style: "normal" };
let fontsPromise: Promise<Font[]> | null = null;

async function loadFont(weight: 500 | 700): Promise<Font | null> {
  try {
    const css = await (await fetch(`https://fonts.googleapis.com/css2?family=Rethink+Sans:wght@${weight}`, { signal: AbortSignal.timeout(8000) })).text();
    const url = css.match(/src: url\(([^)]+)\) format\('truetype'\)/)?.[1];
    if (!url) return null;
    const data = await (await fetch(url, { signal: AbortSignal.timeout(8000) })).arrayBuffer();
    return { name: "Rethink", data, weight, style: "normal" };
  } catch {
    return null;
  }
}

function fonts() {
  fontsPromise ??= Promise.all([loadFont(500), loadFont(700)]).then((f) => {
    const ok = f.filter((x): x is Font => !!x);
    if (!ok.length) fontsPromise = null; // try again next time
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
function DotNumber({ value, dot = 14, color = BLUE }: { value: number; dot?: number; color?: string }) {
  const digits = String(value).split("");
  const gap = dot * 0.45;
  const cell = dot + gap;
  const w = digits.length * 5 * cell + (digits.length - 1) * cell;
  const h = 7 * cell;
  const circles: React.ReactNode[] = [];
  digits.forEach((d, di) =>
    (GLYPHS[d] ?? GLYPHS["0"]).forEach((row, y) =>
      row.split("").forEach((on, x) => {
        const cx = di * 6 * cell + x * cell + dot / 2;
        const cy = y * cell + dot / 2;
        circles.push(<circle key={`${di}-${x}-${y}`} cx={cx} cy={cy} r={dot / 2} fill={on === "1" ? color : "#e5e7eb"} />);
      }),
    ),
  );
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`}>
      {circles}
    </svg>
  );
}

function Logo({ p, size }: { p: Platform; size: number }) {
  const icon = BRAND_ICONS[p];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={p === "x" || p === "indiehackers" ? INK : icon.hex}>
      <path d={icon.path} />
    </svg>
  );
}

function QuoteMark({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={BLUE} style={{ marginBottom: size * 0.4, transform: "rotate(180deg)" }}>
      <path d="M3 21c3 0 7-1 7-8V5c0-1.25-.756-2.017-2-2H4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2 1 0 1 0 1 1v1c0 1-1 2-2 2s-1 .008-1 1.031V20c0 1 0 1 1 1z" />
      <path d="M15 21c3 0 7-1 7-8V5c0-1.25-.757-2.017-2-2h-4c-1.25 0-2 .75-2 1.972V11c0 1.25.75 2 2 2h.75c0 2.25.25 4-2.75 4v3c0 1 0 1 1 1z" />
    </svg>
  );
}

// The Orbio mark: a dotted orbit, used as a small footer signature.
function Mark({ size = 28 }: { size?: number }) {
  const dots: React.ReactNode[] = [];
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    dots.push(<circle key={i} cx={12 + Math.cos(a) * 8} cy={12 + Math.sin(a) * 8} r={1.6} fill={i < 5 ? "#ffffff" : "rgba(255,255,255,0.45)"} />);
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ marginRight: Math.round(size * 0.4) }}>
      <rect width="24" height="24" rx="6" fill={BLUE} />
      {dots}
      <circle cx="12" cy="12" r="2.4" fill="#ffffff" />
    </svg>
  );
}

// Faint dot field in a corner, like the app's texture.
function DotField({ w, h }: { w: number; h: number }) {
  const cols = 14;
  const rows = 10;
  const circles: React.ReactNode[] = [];
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      const fade = Math.max(0, 1 - Math.hypot(cols - x, y) / 13);
      if (fade > 0.05) circles.push(<circle key={`${x}-${y}`} cx={x * 22 + 4} cy={y * 22 + 4} r={2.4} fill={BLUE} opacity={fade * 0.35} />);
    }
  return (
    <svg width={cols * 22} height={rows * 22} style={{ position: "absolute", top: 0, right: 0 }} viewBox={`0 0 ${cols * 22} ${rows * 22}`}>
      {w > 0 && h > 0 ? circles : null}
    </svg>
  );
}

function Frame({ w, h, children, left, right }: { w: number; h: number; children: React.ReactNode; left: React.ReactNode; right: React.ReactNode }) {
  const pad = Math.round(w * 0.065);
  return (
    <div style={{ width: w, height: h, display: "flex", flexDirection: "column", justifyContent: "space-between", padding: pad, background: "#ffffff", color: INK, fontFamily: "Rethink", position: "relative" }}>
      <DotField w={w} h={h} />
      <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>{children}</div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: Math.round(w * 0.022), color: MUTED }}>
        <div style={{ display: "flex", alignItems: "center", gap: 12 }}>{left}</div>
        <div style={{ display: "flex", alignItems: "center" }}>{right}</div>
      </div>
    </div>
  );
}

const fit = (text: string, base: number, w: number) => {
  // Shrink type for long text so it never overflows.
  const scale = w / 1200;
  const len = text.length;
  const f = len < 80 ? 1 : len < 140 ? 0.86 : len < 220 ? 0.74 : 0.62;
  return Math.round(base * f * scale);
};

// ---------- single images ----------

function QuoteVisual({ d, w, h }: { d: StoryData; w: number; h: number }) {
  const q = d.cardQuote;
  return (
    <Frame
      w={w}
      h={h}
      left={d.people > 1 ? `${d.people} people raised this` : d.product}
      right={d.domain}
    >
      <div style={{ display: "flex", fontSize: Math.round(w * 0.02), color: BLUE, fontWeight: 700, marginBottom: Math.round(h * 0.03) }}>{d.product}</div>
      <div style={{ display: "flex", fontSize: fit(d.headline, 60, w), fontWeight: 700, lineHeight: 1.1, letterSpacing: -1.5 }}>{d.headline}</div>
      {q && (
        <div style={{ display: "flex", flexDirection: "column", gap: 14, borderLeft: `6px solid ${BLUE}`, paddingLeft: 28, marginTop: Math.round(h * 0.05) }}>
          <div style={{ display: "flex", fontSize: fit(q.text, 34, w), lineHeight: 1.35, fontWeight: 500 }}>&ldquo;{q.text}&rdquo;</div>
          <div style={{ display: "flex", alignItems: "center", gap: 10, fontSize: Math.round(w * 0.019), color: MUTED }}>
            {q.platform && <Logo p={q.platform} size={Math.round(w * 0.02)} />}
            {q.source}
          </div>
        </div>
      )}
    </Frame>
  );
}

function ProofVisual({ d, w, h }: { d: StoryData; w: number; h: number }) {
  const n = Math.max(d.people, 1);
  return (
    <Frame
      w={w}
      h={h}
      left={
        <>
          <Mark size={Math.round(w * 0.026)} />
          <span>{PROOF_SIGNATURE}</span>
        </>
      }
      right={d.domain}
    >
      <DotNumber value={n} dot={Math.round(w * 0.016)} />
      <div style={{ display: "flex", fontSize: Math.round(w * 0.03), color: MUTED, marginTop: Math.round(h * 0.03), fontWeight: 500 }}>
        {n === 1 ? "person described this problem" : "people described this problem, in their own words"}
      </div>
      <div style={{ display: "flex", fontSize: fit(d.pain, 56, w), fontWeight: 700, lineHeight: 1.12, letterSpacing: -1.2, marginTop: Math.round(h * 0.04) }}>{d.pain}</div>
      <div style={{ display: "flex", gap: 14, marginTop: Math.round(h * 0.05), alignItems: "center" }}>
        {d.platforms.map((p) => (
          <div key={p} style={{ display: "flex", alignItems: "center", gap: 10, padding: "10px 18px", borderRadius: 999, background: SOFT, fontSize: Math.round(w * 0.018) }}>
            <Logo p={p} size={Math.round(w * 0.02)} /> {PLATFORM_LABEL[p]}
          </div>
        ))}
      </div>
    </Frame>
  );
}

// ---------- carousel slides (4:5), also the frames of the video ----------

export function slideCount(d: StoryData) {
  return 1 + Math.min(d.quotes.length, 3) + 2;
}

function Dots({ i, n, w }: { i: number; n: number; w: number }) {
  const s = Math.round(w * 0.009);
  return (
    <div style={{ display: "flex", gap: s }}>
      {Array.from({ length: n }, (_, k) => (
        <div key={k} style={{ display: "flex", width: k === i ? s * 3 : s, height: s, borderRadius: s, background: k === i ? BLUE : "#d1d5db" }} />
      ))}
    </div>
  );
}

function Slide({ d, i, w, h }: { d: StoryData; i: number; w: number; h: number }) {
  const n = slideCount(d);
  const quotes = d.quotes.slice(0, 3);
  const left = (
    <>
      <Mark size={Math.round(w * 0.03)} />
      <span>{d.product}</span>
    </>
  );
  const right = <Dots i={i} n={n} w={w} />;
  const label = (text: string) => <div style={{ display: "flex", fontSize: Math.round(w * 0.026), color: BLUE, fontWeight: 700, marginBottom: Math.round(h * 0.03) }}>{text}</div>;

  if (i === 0)
    return (
      <Frame w={w} h={h} left={left} right={right}>
        {label("A problem real people keep describing")}
        <div style={{ display: "flex", fontSize: fit(d.pain, 100, w), fontWeight: 700, lineHeight: 1.08, letterSpacing: -2 }}>{d.pain}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 24, marginTop: Math.round(h * 0.06) }}>
          <DotNumber value={Math.max(d.people, 1)} dot={Math.round(w * 0.011)} />
          <div style={{ display: "flex", fontSize: Math.round(w * 0.03), color: MUTED, fontWeight: 500 }}>people said so. Here is what they wrote.</div>
        </div>
      </Frame>
    );

  if (i <= quotes.length) {
    const q = quotes[i - 1];
    return (
      <Frame w={w} h={h} left={left} right={right}>
        <QuoteMark size={Math.round(w * 0.09)} />
        <div style={{ display: "flex", fontSize: fit(q.text, 86, w), fontWeight: 500, lineHeight: 1.3, letterSpacing: -0.5 }}>{q.text}</div>
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: Math.round(h * 0.05), fontSize: Math.round(w * 0.028), color: MUTED }}>
          <Logo p={q.platform} size={Math.round(w * 0.034)} />
          {q.source}
        </div>
      </Frame>
    );
  }

  if (i === quotes.length + 1)
    return (
      <Frame w={w} h={h} left={left} right={right}>
        {label(`How ${d.product} fixes it`)}
        <div style={{ display: "flex", fontSize: fit(d.headline, 86, w), fontWeight: 700, lineHeight: 1.1, letterSpacing: -1.5 }}>{d.headline}</div>
        <div style={{ display: "flex", fontSize: fit(d.resolution, 52, w), color: "#374151", lineHeight: 1.4, marginTop: Math.round(h * 0.04), fontWeight: 500 }}>{d.resolution}</div>
      </Frame>
    );

  return (
    <div style={{ width: w, height: h, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", gap: Math.round(h * 0.035), background: BLUE, color: "#ffffff", fontFamily: "Rethink", padding: Math.round(w * 0.08) }}>
      <Mark size={Math.round(w * 0.1)} />
      <div style={{ display: "flex", fontSize: Math.round(w * 0.07), fontWeight: 700, letterSpacing: -1.5, textAlign: "center" }}>{d.product}</div>
      <div style={{ display: "flex", fontSize: Math.round(w * 0.04), fontWeight: 500, opacity: 0.9 }}>{d.domain}</div>
      <div style={{ display: "flex", marginTop: Math.round(h * 0.03), fontSize: Math.round(w * 0.024), opacity: 0.75, textAlign: "center" }}>
        {CLOSING_LINE}
      </div>
    </div>
  );
}

// ---------- rendering ----------

export async function renderVisual(d: StoryData, kind: VisualKind, size: VisualSize) {
  const { w, h } = SIZES[size];
  const el = kind === "proof" ? <ProofVisual d={d} w={w} h={h} /> : <QuoteVisual d={d} w={w} h={h} />;
  return new ImageResponse(el, { width: w, height: h, fonts: await fonts() });
}

export async function renderSlide(d: StoryData, i: number, size: VisualSize = "portrait") {
  const { w, h } = SIZES[size];
  return new ImageResponse(<Slide d={d} i={i} w={w} h={h} />, { width: w, height: h, fonts: await fonts() });
}
