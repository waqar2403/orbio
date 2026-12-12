// Thin client for the Olostep HTTP API: scrape, search and answers.
// Every call reports the credits it used so a run can show its cost.

const BASE = "https://api.olostep.com/v1";

export class OlostepError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
  }
}

function key(): string {
  const k = process.env.OLOSTEP_API_KEY;
  if (!k) throw new OlostepError("OLOSTEP_API_KEY is not set in .env.local");
  return k;
}

async function post<T>(path: string, body: unknown, timeoutMs = 90_000): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key()}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const text = await res.text();
  if (!res.ok) {
    let msg = text.slice(0, 300);
    try {
      const j = JSON.parse(text);
      msg = j?.error?.message || j?.message || msg;
    } catch {}
    throw new OlostepError(`Olostep ${path} failed (${res.status}): ${msg}`, res.status);
  }
  return JSON.parse(text) as T;
}

export type ScrapeResult = { url: string; markdown: string; credits: number };

export async function scrape(
  url: string,
  opts: { waitMs?: number; maxChars?: number } = {},
): Promise<ScrapeResult> {
  const d = await post<{
    result?: { markdown_content?: string | null; markdown_hosted_url?: string | null };
    credits_consumed?: number;
  }>("/scrapes", {
    url_to_scrape: url,
    formats: ["markdown"],
    ...(opts.waitMs ? { wait_before_scraping: opts.waitMs } : {}),
  });
  let markdown = d.result?.markdown_content ?? "";
  if (!markdown && d.result?.markdown_hosted_url) {
    const r = await fetch(d.result.markdown_hosted_url, { signal: AbortSignal.timeout(30_000) });
    if (r.ok) markdown = await r.text();
  }
  const max = opts.maxChars ?? 40_000;
  return { url, markdown: markdown.slice(0, max), credits: d.credits_consumed ?? 1 };
}

export type SearchLink = { url: string; title: string; description: string };

export async function search(
  query: string,
  opts: { includeDomains?: string[]; limit?: number } = {},
): Promise<{ links: SearchLink[]; credits: number }> {
  const d = await post<{
    result?: { links?: { url: string; title?: string; description?: string }[] };
    credits_consumed?: number;
  }>("/searches", {
    query,
    limit: opts.limit ?? 5,
    ...(opts.includeDomains?.length ? { include_domains: opts.includeDomains } : {}),
  });
  const links = (d.result?.links ?? []).map((l) => ({
    url: l.url,
    title: l.title ?? "",
    description: l.description ?? "",
  }));
  return { links, credits: d.credits_consumed ?? 15 };
}

export type AnswerResult = {
  json: Record<string, string>;
  sources: string[];
  credits: number;
};

export async function answer(
  task: string,
  jsonFormat: Record<string, string>,
): Promise<AnswerResult> {
  const d = await post<{
    result?: { json_content?: string; sources?: string[] };
    credits_consumed?: number;
  }>("/answers", { task, json_format: jsonFormat }, 120_000);
  let json: Record<string, string> = {};
  try {
    json = JSON.parse(d.result?.json_content ?? "{}");
  } catch {}
  return { json, sources: d.result?.sources ?? [], credits: d.credits_consumed ?? 20 }; // Answers: 20 credits per request (docs)
}

// Site map, ranked by relevance to a search query when one is given.
export async function map(url: string, opts: { query?: string; topN?: number } = {}): Promise<{ urls: string[]; credits: number }> {
  const d = await post<{ urls?: string[]; credits_consumed?: number }>(
    "/maps",
    { url, ...(opts.query ? { search_query: opts.query } : {}), top_n: opts.topN ?? 20 },
    130_000,
  );
  return { urls: d.urls ?? [], credits: d.credits_consumed ?? 1 };
}
