export type Platform =
  | "x"
  | "reddit"
  | "hn"
  | "indiehackers"
  | "producthunt"
  | "stackoverflow";

export const PLATFORM_LABEL: Record<Platform, string> = {
  x: "X",
  reddit: "Reddit",
  hn: "Hacker News",
  indiehackers: "Indie Hackers",
  producthunt: "Product Hunt",
  stackoverflow: "Stack Overflow",
};

// How far a run digs. Code reads the numbers; the model never chooses them.
export type Depth = "quick" | "standard" | "deep";

export type OlostepEndpoint = "maps" | "scrapes" | "searches" | "answers";
export type OlostepUsage = Record<OlostepEndpoint, number>;
export const OLOSTEP_ENDPOINTS: { id: OlostepEndpoint; label: string; one: string; job: string }[] = [
  { id: "maps", label: "Maps", one: "Map", job: "Ranks your site's pages for the feature" },
  { id: "scrapes", label: "Scrapes", one: "Scrape", job: "Reads your pages, X search results and full threads" },
  { id: "searches", label: "Searches", one: "Search", job: "Finds threads on Reddit, Hacker News and more" },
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
};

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
export type MediaKind = "quote" | "proof" | "carousel" | "video";
export type MediaChoice = { kind: MediaKind; size?: "landscape" | "square" | "portrait" };

export type Net = "x" | "linkedin";
export type DemoDelivery = {
  net: Net;
  status: "draft" | "scheduled" | "published";
  at: number;
  publishAt?: number;
  content: string;
  media: MediaChoice;
};

export type Post = {
  storyId: string;
  x: string;
  linkedin: string;
  cardHeadline: string;
  cardQuote: string;
  cardQuoteSource: string;
  where: { place: string; reason: string }[];
  link: string;
  rejected?: string;
  editedAt?: number;
  media?: MediaChoice;
};

export type StepId = "read" | "plan" | "discover" | "judge" | "stories" | "verify" | "posts";

export const STEPS: { id: StepId; label: string }[] = [
  { id: "read", label: "Read the product" },
  { id: "plan", label: "Plan the searches" },
  { id: "discover", label: "Find real conversations" },
  { id: "judge", label: "Judge the evidence" },
  { id: "stories", label: "Write user stories" },
  { id: "verify", label: "Check claims against sources" },
  { id: "posts", label: "Write the posts" },
];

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
  input: RunInput;
  status: "running" | "done" | "failed" | "abstained";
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
