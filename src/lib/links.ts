// The user's own sources. Shared by the research form and the pipeline.
// A page is read directly (1 Olostep credit). A GitHub repo has its most discussed issues read
// (1 credit). A whole site is searched once, in place of one of the run's planned searches.

export type LinkKind = "page" | "repo" | "site";
export type CustomLink = { url: string; kind: LinkKind; host: string; repo?: string };

export const LINK_KIND: Record<LinkKind, string> = {
  page: "Page, read in full",
  repo: "GitHub repo, most discussed issues",
  site: "Whole site, searched",
};

export function classifyLink(raw: string): CustomLink | null {
  let u: URL;
  try {
    u = new URL(raw.trim());
  } catch {
    return null;
  }
  if (!/^https?:$/.test(u.protocol) || !u.hostname.includes(".")) return null;
  const host = u.hostname.replace(/^www\./, "").toLowerCase();
  const parts = u.pathname.split("/").filter(Boolean);
  if (host === "github.com" && parts.length === 2) return { url: u.toString(), kind: "repo", host, repo: `${parts[0]}/${parts[1]}` };
  if (!parts.length && !u.search) return { url: u.toString(), kind: "site", host };
  return { url: u.toString(), kind: "page", host };
}
