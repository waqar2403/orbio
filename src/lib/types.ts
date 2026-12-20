export type Platform =
  | "x"
  | "reddit"
  | "hn"
  | "indiehackers"
  | "producthunt"
  | "stackoverflow"
  | "quora"
  | "github"
  | "reviews"
  // A page or site the user added as their own source.
  | "web";

export const PLATFORM_LABEL: Record<Platform, string> = {
  x: "X",
  reddit: "Reddit",
  hn: "Hacker News",
  indiehackers: "Indie Hackers",
  producthunt: "Product Hunt",
  stackoverflow: "Stack Overflow",
  quora: "Quora",
  github: "GitHub",
  reviews: "Review sites",
  web: "Web",
};

// Where Orbio looks, grouped by the kind of evidence each source gives.
export const SOURCE_GROUPS: { label: string; hint: string; platforms: Platform[] }[] = [
  { label: "Social", hint: "Complaints and questions as people post them", platforms: ["x", "reddit"] },
  { label: "Communities", hint: "Founders and developers comparing notes", platforms: ["hn", "indiehackers", "producthunt"] },
  { label: "Q&A", hint: "People asking how to get the job done", platforms: ["stackoverflow", "quora"] },
  { label: "Issues and reviews", hint: "Bug reports on GitHub, reviews on G2 and Capterra", platforms: ["github", "reviews"] },
];
export const ALL_SOURCES: Platform[] = SOURCE_GROUPS.flatMap((g) => g.platforms);

// How far a run digs. Code reads the numbers; the model never chooses them.
export type Depth = "quick" | "standard" | "deep";

export type OlostepEndpoint = "maps" | "scrapes" | "searches" | "answers";
export type OlostepUsage = Record<OlostepEndpoint, number>;
export const OLOSTEP_ENDPOINTS: { id: OlostepEndpoint; label: string; one: string; job: string }[] = [
  { id: "maps", label: "Maps", one: "Map", job: "Ranks your site's pages for the feature" },
  { id: "scrapes", label: "Scrapes", one: "Scrape", job: "Reads your pages, X and GitHub issue search, and full threads" },
  { id: "searches", label: "Searches", one: "Search", job: "Finds threads, reviews and Q&A on each source" },
  { id: "answers", label: "Answers", one: "Answer", job: "Checks each story's key claim on the live web" },
];

export const DEPTHS: Record<
  Depth,
  { label: string; blurb: string; minutes: string; credits: string; pages: number; queries: number; perSearch: number; xPosts: number; threads: number; followUp: number }
> = {
  quick: { label: "Quick", blurb: "A first look. Fewer searches, snippets only.", minutes: "3 to 5", credits: "80 to 130", pages: 2, queries: 6, perSearch: 5, xPosts: 8, threads: 0, followUp: 0 },
  standard: { label: "Standard", blurb: "Reads the best threads in full.", minutes: "6 to 9", credits: "150 to 250", pages: 4, queries: 10, perSearch: 6, xPosts: 12, threads: 8, followUp: 0 },
  deep: { label: "Deep", blurb: "More searches, then a second round using the exact words people used.", minutes: "9 to 15", credits: "300 to 450", pages: 6, queries: 14, perSearch: 8, xPosts: 15, threads: 16, followUp: 6 },
};

export type RunInput = {
  productUrl: string;
  docsUrl?: string;
  feature: string;
  buyer: string;
  depth?: Depth;
  // The sources to search. Missing on older runs, which searched every source they knew.
  sources?: Platform[];
  // Pages or sites the user added: a page is read, a site is searched. At most MAX_LINKS.
  links?: string[];
  // How many posts to deliver. Older runs wrote one post per story.
  postCount?: number;
  // A different count per network. postCount is then the larger of the two.
  postCounts?: Record<Net, number>;
  // The voice for each network. Older runs used the default voice.
  tones?: Record<Net, ToneChoice>;
};

export const MAX_LINKS = 5;
export const POST_COUNT = { min: 1, max: 10, default: 5 };

// ---------- tone: chosen per network when a run starts ----------

export type TonePreset = "professional" | "casual" | "twitter" | "fun" | "custom";
export type ToneChoice = { preset: TonePreset; custom?: string };
export const TONES: Record<TonePreset, { label: string; blurb: string; guide: string }> = {
  professional: {
    label: "Professional",
    blurb: "Clear and credible",
    guide: "Professional: clear, credible and measured. Full sentences, no slang, no emoji.",
  },
  casual: {
    label: "Casual",
    blurb: "Like talking to a peer",
    guide: "Casual: relaxed and conversational, like talking to a peer. Contractions and plain words, no emoji walls.",
  },
  twitter: {
    label: "Twitter style",
    blurb: "Punchy, short lines",
    guide: "Twitter style: punchy and native to X. A strong first line, short lines, one idea, lowercase is fine, no hashtag spam.",
  },
  fun: {
    label: "Fun",
    blurb: "Playful and witty",
    guide: "Fun: playful and witty with light humor. At most 2 emoji, and never at the expense of the facts.",
  },
  custom: { label: "Custom", blurb: "Describe your own", guide: "" },
};
export const DEFAULT_TONES: Record<Net, ToneChoice> = { x: { preset: "twitter" }, linkedin: { preset: "professional" } };
export const toneGuide = (t?: ToneChoice) =>
  !t ? "" : t.preset === "custom" ? `Custom: ${t.custom?.trim() || "plain and direct"}` : TONES[t.preset].guide;
// A tone sent from a form: a preset, or custom words of up to 200 characters. Null if it isn't valid.
export function parseTone(v: unknown): ToneChoice | null {
  if (!v || typeof v !== "object") return null;
  const { preset, custom } = v as { preset?: unknown; custom?: unknown };
  if (typeof preset !== "string" || !(preset in TONES)) return null;
  if (preset !== "custom") return { preset: preset as TonePreset };
  const words = typeof custom === "string" ? custom.trim().slice(0, 200) : "";
  return words ? { preset: "custom", custom: words } : null;
}
export const toneLabel = (t?: ToneChoice) => (!t ? "Default" : t.preset === "custom" ? t.custom?.trim() || "Custom" : TONES[t.preset].label);

// ---------- angles: each post takes a different way into a problem buyers raised ----------

export type Angle = "pain" | "story" | "howto" | "insight" | "compare" | "proof";
export const ANGLES: Record<Angle, { label: string; brief: string }> = {
  pain: { label: "Pain point", brief: "Open with the problem in the words people used (paraphrase it, or quote one verified quote), then show the fix." },
  story: { label: "Buyer story", brief: "Tell the buyer's story in a few lines: who they are, the situation, what they tried, what broke and how the feature fixes it." },
  howto: { label: "How-to", brief: "Give a practical tip or 2 to 4 short steps that solve this problem, with the feature as the tool that does the hard part." },
  insight: { label: "Insight", brief: "Share one non-obvious lesson about this problem drawn from what people said, then where the feature fits." },
  compare: { label: "Before and after", brief: "Contrast what people do today (their workaround or current tool, described generically) with doing it with the feature." },
  proof: { label: "Demand signal", brief: "Lead with how many people raised this and where, quote one of them briefly, then give the answer." },
};
// The order angles are handed out, so a short run still gets variety.
export const ANGLE_ORDER: Angle[] = ["pain", "story", "howto", "insight", "compare", "proof"];

export type Fact = { id: string; claim: string; quote: string; sourceUrl: string };

export type ProductBrief = {
  name: string;
  oneLiner: string;
  featureSummary: string;
  problemsSolved: string[];
  alternatives?: string[];
  facts: Fact[];
};

export type PlannedQuery = { platform: Platform; query: string; why: string; angle?: string; round?: number };

export type Evidence = {
  id: string;
  platform: Platform;
  url: string;
  title: string;
  author?: string;
  date?: string;
  engagement?: string;
  text: string;
  query: string;
};

export type ClusterQuote = { evidenceId: string; quote: string; verified: boolean };

export type Cluster = {
  id: string;
  pain: string;
  whoFeelsIt: string;
  fit: number; // 0 to 3, how directly the feature solves it
  fitReason: string;
  quotes: ClusterQuote[];
  people: number; // distinct sources with a verified quote
  platforms: Platform[];
  score: number;
  qualifies: boolean;
};

export type ClaimCheck = {
  claim: string;
  factId?: string;
  verdict: "supported" | "unclear" | "contradicted";
  note: string;
  sources: string[];
};

export type Story = {
  id: string;
  clusterId: string;
  title: string;
  persona: string;
  situation: string;
  tried: string;
  broke: string;
  resolution: string;
  evidenceIds: string[];
  factIds: string[];
  checks: ClaimCheck[];
};

// What goes out with a post. Images are drawn from the run's verified quotes.
export type MediaKind = "quote" | "proof" | "fix" | "comment" | "carousel" | "video";
export type ImageLayout = "quote" | "proof" | "fix" | "comment";
export type Theme = "clean" | "ink" | "blue" | "paper";
export type Deck = "story" | "voices" | "breakdown";
export type Sound = "none" | "calm" | "pulse" | "bright";
export type MediaChoice = {
  kind: MediaKind;
  size?: "landscape" | "square" | "portrait";
  theme?: Theme;
  deck?: Deck;
  sound?: Sound;
};

export const THEMES: Record<Theme, { label: string; swatch: [string, string] }> = {
  clean: { label: "Clean", swatch: ["#ffffff", "#2563eb"] },
  ink: { label: "Ink", swatch: ["#050a1a", "#60a5fa"] },
  blue: { label: "Blue", swatch: ["#2563eb", "#ffffff"] },
  paper: { label: "Paper", swatch: ["#f7f4ec", "#1d4ed8"] },
};
export const LAYOUTS: Record<ImageLayout, { label: string; blurb: string }> = {
  quote: { label: "Quote", blurb: "Headline and the strongest quote" },
  proof: { label: "Proof", blurb: "How many people raised it, and where" },
  fix: { label: "Problem and fix", blurb: "The pain next to how the feature fixes it" },
  comment: { label: "Comment", blurb: "One quote as a comment card with its source" },
};
export const DECKS: Record<Deck, { label: string; blurb: string }> = {
  story: { label: "Story", blurb: "The problem, what people said, the fix" },
  voices: { label: "Voices", blurb: "Up to 5 quotes, one per slide" },
  breakdown: { label: "Breakdown", blurb: "What they tried, what broke, the fix" },
};
export const SOUNDS: Record<Sound, { label: string; blurb: string }> = {
  none: { label: "No sound", blurb: "Silent, for autoplay feeds" },
  calm: { label: "Calm", blurb: "Soft ambient pad" },
  pulse: { label: "Pulse", blurb: "Steady beat with a bass line" },
  bright: { label: "Bright", blurb: "Light plucked arpeggio" },
};

// ---------- quality check: an internal second pass that grades every post before it is delivered ----------

export type ReviewCheck = "relevance" | "grounding" | "specificity" | "voice" | "fit";
export const REVIEW_CHECKS: Record<ReviewCheck, { label: string; question: string }> = {
  relevance: { label: "Relevance", question: "Is it about the problem people raised, and does the feature answer it?" },
  grounding: { label: "Grounding", question: "Is every product claim backed by a checked fact, with nothing made up?" },
  specificity: { label: "Specificity", question: "Does it use concrete details instead of generic marketing?" },
  voice: { label: "Voice", question: "Does it read like a person, without hype, clichés or bait?" },
  fit: { label: "Platform fit", question: "Does it suit the network: length, hook, structure?" },
};
export type ReviewVerdict = "ready" | "revise" | "hold";
export type PostReview = {
  verdict: ReviewVerdict;
  score: number; // 0 to 100
  checks: Record<ReviewCheck, number>; // 1 to 5
  summary: string;
  notes: string[];
  reviewedText: string; // the exact text that was graded, so an edit shows the review is out of date
  revised?: boolean; // the writer already rewrote it once with the critic's notes
  at: number;
};

export type Net = "x" | "linkedin";
export type DemoDelivery = {
  net: Net;
  status: "draft" | "scheduled" | "published";
  at: number;
  publishAt?: number;
  content: string;
  media: MediaChoice;
  live?: string; // the Postiz channel name, when it went to the account's own Postiz
};

export type Post = {
  // P1, P2 and so on. Older runs had one post per story and no id: their key is the story id.
  id?: string;
  // The story (and through it, the problem) this post draws on.
  storyId: string;
  angle?: Angle;
  x: string;
  linkedin: string;
  cardHeadline: string;
  cardQuote: string;
  cardQuoteSource: string;
  where: { place: string; reason: string }[];
  link: string;
  rejected?: string;
  // Older runs only: the critic held the post back.
  heldByCritic?: boolean;
  editedAt?: number;
  media?: MediaChoice;
  // Internal quality check results. Never shown to users.
  review?: Partial<Record<Net, PostReview>>;
  // The networks this post is for, when the run asked for different counts. Missing means both.
  nets?: Net[];
};

export const NETS: Net[] = ["x", "linkedin"];
export const postNets = (p: Pick<Post, "nets">): Net[] => (p.nets?.length ? p.nets : NETS);

export const postKey = (p: Pick<Post, "id" | "storyId">) => p.id ?? p.storyId;
export const findPost = (run: Pick<Run, "posts">, key: string) => run.posts?.find((p) => postKey(p) === key);
export const POST_KEY = /^[SP]\d+$/;

export type StepId = "read" | "plan" | "discover" | "judge" | "stories" | "verify" | "posts" | "review";

export const STEPS: { id: StepId; label: string }[] = [
  { id: "read", label: "Read the product" },
  { id: "plan", label: "Plan the searches" },
  { id: "discover", label: "Find real conversations" },
  { id: "judge", label: "Judge the evidence" },
  { id: "stories", label: "Write user stories" },
  { id: "verify", label: "Check claims against sources" },
  { id: "posts", label: "Write the posts" },
  { id: "review", label: "Quality check" },
];

// Runs made before the critic existed have no review step: show only the steps a run has.
export const stepsOf = (run: Run) => STEPS.filter((s) => run.steps[s.id]);

// What people see while a run works: four plain phases instead of the internal steps.
export const PHASES: { label: string; sub: string; steps: StepId[] }[] = [
  { label: "Understanding your product", sub: "Reading your site and docs", steps: ["read"] },
  { label: "Listening to your market", sub: "Finding where your buyers talk about this problem", steps: ["plan", "discover"] },
  { label: "Finding what matters", sub: "Grouping what people said and checking it", steps: ["judge", "stories", "verify"] },
  { label: "Creating your content", sub: "Writing and polishing your posts", steps: ["posts", "review"] },
];

// Rough share of the work in each step, for a progress bar that moves at an honest pace.
const STEP_WEIGHT: Record<StepId, number> = { read: 10, plan: 5, discover: 30, judge: 15, stories: 10, verify: 10, posts: 10, review: 10 };
const finished = (st?: { status: string }) => !!st && (st.status === "done" || st.status === "skipped");

export function progressOf(run: Run) {
  const steps = stepsOf(run);
  const total = steps.reduce((n, s) => n + STEP_WEIGHT[s.id], 0);
  const done = steps.reduce((n, s) => n + (finished(run.steps[s.id]) ? STEP_WEIGHT[s.id] : run.steps[s.id].status === "running" ? STEP_WEIGHT[s.id] / 2 : 0), 0);
  const current = PHASES.findIndex((ph) => ph.steps.some((id) => run.steps[id] && !finished(run.steps[id])));
  const phase = current === -1 ? PHASES.length - 1 : current;
  // How far along each phase is, from 0 to 1, for the dot grids.
  const fill = PHASES.map((ph) => {
    const ids = ph.steps.filter((id) => run.steps[id]);
    const all = ids.reduce((n, id) => n + STEP_WEIGHT[id], 0);
    const got = ids.reduce((n, id) => n + (finished(run.steps[id]) ? STEP_WEIGHT[id] : run.steps[id].status === "running" ? STEP_WEIGHT[id] / 2 : 0), 0);
    return all ? got / all : 1;
  });
  return {
    percent: Math.min(99, Math.round((done / total) * 100)),
    phase,
    fill,
    phases: PHASES.map((ph, i) => (i < phase || current === -1 ? "done" : i === phase ? "active" : "waiting") as "done" | "active" | "waiting"),
  };
}

export type StepState = {
  status: "waiting" | "running" | "done" | "failed" | "skipped";
  detail?: string;
  startedAt?: number;
  endedAt?: number;
};

export type LogLine = { at: number; text: string };

export type Run = {
  id: string;
  sample?: boolean;
  model?: string;
  createdAt: number;
  // When the host will end the run (see limits.ts). Missing when there is no time limit.
  deadline?: number;
  input: RunInput;
  status: "running" | "done" | "failed" | "abstained";
  // The account that started the run. Runs from before accounts have none and belong to the demo account.
  owner?: string;
  error?: string;
  steps: Record<StepId, StepState>;
  log: LogLine[];
  credits: number;
  // Completed Olostep calls by endpoint, so a run can show what Olostep did.
  olostep?: OlostepUsage;
  tokens: { input: number; output: number };
  brief?: ProductBrief;
  queries?: PlannedQuery[];
  evidence?: Evidence[];
  clusters?: Cluster[];
  abstainReason?: string;
  stories?: Story[];
  posts?: Post[];
  // Retain older receipts alongside local demo entries.
  postiz?: Record<string, DemoDelivery | { status: string; at: number; detail?: string }>;
};
