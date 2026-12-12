// Parses the markdown Olostep returns for an X search page into posts.
// Each post looks like:
//   ## @handle · Name
//   *Sun Dec 06 00:27:06 +0000 2026 · likes 5 · reposts 0 · replies 7*
//   text...
//   [View post](https://x.com/handle/status/123)

export type XPost = {
  handle: string;
  name: string;
  date: string;
  likes: number;
  reposts: number;
  replies: number;
  text: string;
  url: string;
};

export function parseXSearch(markdown: string): XPost[] {
  const posts: XPost[] = [];
  const chunks = markdown.split(/\n(?=## @)/);
  for (const chunk of chunks) {
    const head = chunk.match(/^## @([A-Za-z0-9_]+)\s*·\s*(.*)$/m);
    const url = chunk.match(/\[View post\]\((https:\/\/x\.com\/[^)]+\/status\/\d+)\)/);
    if (!head || !url) continue;
    const meta = chunk.match(/^\*(.+?)\*$/m);
    const metaText = meta?.[1] ?? "";
    const num = (k: string) => Number(metaText.match(new RegExp(`${k} (\\d+)`))?.[1] ?? 0);
    const date = metaText.split("·")[0]?.trim() ?? "";
    const start = meta ? chunk.indexOf(meta[0]) + meta[0].length : chunk.indexOf("\n");
    const end = chunk.indexOf(url[0]);
    const text = chunk.slice(start, end).replace(/\n-{3,}\s*$/, "").trim();
    if (!text) continue;
    posts.push({
      handle: head[1],
      name: head[2].trim(),
      date,
      likes: num("likes"),
      reposts: num("reposts"),
      replies: num("replies"),
      text,
      url: url[1],
    });
  }
  return posts;
}
