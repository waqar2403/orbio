// Turns the markdown of a GitHub issue search page (github.com/search?type=issues), as Olostep
// Scrape returns it, into issues: title, first lines and link. Signed-out issue search is public.

export type GitHubIssue = { url: string; title: string; description: string };

export const githubIssueSearch = (query: string) => `https://github.com/search?q=${encodeURIComponent(query)}&type=issues`;

// GitHub wraps matched words in _underscores_ and Olostep escapes markdown characters.
// Undo both, without touching snake_case words.
function unmark(s: string) {
  return s
    .replace(/(^|[^\w\\])_([^_\n]+?)_(?=\W|$)/g, "$1$2")
    .replace(/\\(.)/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

const ISSUE_LINK = /^\[(.+)\]\((\/[^/\s)]+\/[^/\s)]+\/(?:issues|discussions)\/\d+)\)\s*$/;
const META = /^(\*|·|!\[|\[|status:|type:|#)/;

export function parseGitHubIssues(md: string): GitHubIssue[] {
  const lines = md.split("\n");
  const seen = new Set<string>();
  const out: GitHubIssue[] = [];
  lines.forEach((line, i) => {
    const m = line.trim().match(ISSUE_LINK);
    if (!m) return;
    const url = `https://github.com${m[2]}`;
    if (seen.has(url)) return;
    seen.add(url);
    // The first plain line after the title is the start of the issue body, when GitHub shows one.
    let description = "";
    for (const next of lines.slice(i + 1, i + 6)) {
      const l = next.trim();
      if (!l) continue;
      // Labels such as "bug" also sit here: body text is a sentence, so keep only longer lines.
      if (!META.test(l) && l.length >= 40 && l.includes(" ")) description = unmark(l).replace(/\s*\.\.\.$/, "");
      break;
    }
    out.push({ url, title: unmark(m[1]), description });
  });
  return out;
}
