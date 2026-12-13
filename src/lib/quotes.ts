// ---------- quote checking: a quote counts only if it is really in the source ----------

function norm(s: string) {
  return s
    .toLowerCase()
    .replace(/[‘’‚‛]/g, "'")
    .replace(/[“”„‟]/g, '"')
    .replace(/[*_`#>\[\]()]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function quoteIsInSource(quote: string, source: string): boolean {
  const src = norm(source);
  const parts = quote
    .split(/\.\.\.|…/)
    .map((p) => norm(p).replace(/^["']|["']$/g, "").trim())
    .filter((p) => p.length > 0);
  if (!parts.length) return false;
  if (parts.join(" ").length < 15) return false;
  return parts.every((p) => src.includes(p));
}
