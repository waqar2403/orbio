import "server-only";
import { cache } from "react";
import { cacheLife } from "next/cache";
import { guardedFetchText } from "guarded-fetch";
import { parse, type HTMLElement } from "node-html-parser";
import type { Net } from "./types";

export type PostProfile = {
  name?: string;
  username?: string;
  picture?: string;
  url?: string;
};
export type PostProfiles = Partial<Record<Net, PostProfile>>;

type Account = { net: Net; username: string; url: string };
const xPages = new Set(["home", "explore", "i", "intent", "login", "search", "share", "signup", "privacy", "tos", "settings", "messages", "notifications"]);

// Accept account links only. Shares, individual posts and search URLs aren't publishers.
function accountLink(value: string): Account | undefined {
  const url = URL.parse(value.startsWith("//") ? "https:" + value : value);
  if (!url || !["http:", "https:"].includes(url.protocol)) return;
  const host = url.hostname.replace(/^(www|mobile)\./, "");
  if (host === "x.com" || host === "twitter.com") {
    const username = url.pathname.match(/^\/([a-z0-9_]{1,15})\/?$/i)?.[1];
    if (username && !xPages.has(username.toLowerCase())) {
      return { net: "x", username, url: `https://x.com/${username}` };
    }
  }
  if (/^(?:[a-z]{2}\.)?linkedin\.com$/.test(host)) {
    const match = url.pathname.match(/^\/(in|company|school|showcase)\/([\w-]+)\/?$/);
    if (match) return { net: "linkedin", username: match[2], url: `https://www.linkedin.com/${match[1]}/${match[2]}` };
  }
}

function findAccounts(page: HTMLElement) {
  const accounts: Partial<Record<Net, Account>> = {};
  const site = page.querySelector('meta[name="twitter:site"]')?.getAttribute("content")?.trim();
  const twitter = site && accountLink("https://x.com/" + site.replace(/^@/, ""));
  if (twitter) accounts.x = twitter;

  // Prefer explicit brand identities, then the site's own social navigation.
  const sameAs: string[] = [];
  for (const script of page.querySelectorAll('script[type="application/ld+json"]')) {
    try {
      const data = JSON.parse(script.rawText);
      for (const entry of [data].flat().flatMap((item) => item?.["@graph"] ?? item)) {
        if (!["Organization", "Corporation", "Brand", "WebSite", "Product", "SoftwareApplication"].includes(entry?.["@type"])) continue;
        for (const link of [entry.sameAs].flat()) if (typeof link === "string") sameAs.push(link);
      }
    } catch {
      // Invalid structured data shouldn't hide usable links in the footer.
    }
  }
  const navigation = page.querySelectorAll('footer a[href], header a[href], nav a[href], [rel~="me"][href]');
  const social = page.querySelectorAll("a[href]").filter((a) => {
    const label = a.getAttribute("aria-label") || a.getAttribute("title") || a.text;
    return /^(?:follow us on )?(?:x|twitter|linkedin)$/i.test(label.trim());
  });
  const href = (a: HTMLElement) => a.getAttribute("href") ?? "";
  for (const links of [sameAs, navigation.map(href), social.map(href)]) {
    const candidates = links.map(accountLink).filter((a): a is Account => !!a);
    for (const net of ["x", "linkedin"] as const) {
      const matches = candidates.filter((a) => a.net === net);
      if (matches.length && matches.every((a) => a.url.toLowerCase() === matches[0].url.toLowerCase())) {
        accounts[net] ??= matches[0];
      }
    }
  }
  return accounts;
}

async function readPage(url: string) {
  const html = await guardedFetchText(url, {
    throwOnHttpError: true,
    maxResponseBytes: 3_000_000,
    timeoutMs: 4500,
    headers: { Accept: "text/html" },
  });
  return parse(html);
}

async function publicProfile(account: Account): Promise<PostProfile | undefined> {
  const page = await readPage(account.url);
  const meta = (field: string) => page.querySelector('meta[property="og:' + field + '"]')?.getAttribute("content")?.trim();
  const canonical = accountLink(meta("url") ?? page.querySelector('link[rel="canonical"]')?.getAttribute("href") ?? "");
  if (!canonical || canonical.url.toLowerCase() !== account.url.toLowerCase()) return;

  const title = meta("title");
  const picture = meta("image");
  if (account.net === "x") {
    const match = title?.match(/^(.+?)\s+\(@(\w+)\)/);
    if (!match || match[2].toLowerCase() !== account.username.toLowerCase()) return;
    return {
      name: match[1],
      username: match[2],
      url: canonical.url,
      picture: picture?.startsWith("https://pbs.twimg.com/profile_images/") ? picture : undefined,
    };
  }
  const label = title?.replace(/\s*\|\s*LinkedIn.*$/i, "").trim();
  const name = canonical.url.includes("/in/") ? label?.split(/\s+-\s+/)[0] : label;
  if (!name || name === "LinkedIn") return;
  return {
    name,
    username: canonical.username,
    url: canonical.url,
    picture: picture?.startsWith("https://media.licdn.com/") ? picture : undefined,
  };
}

async function websiteProfiles(productUrl: string): Promise<PostProfiles> {
  "use cache";
  cacheLife("hours");
  const accounts = findAccounts(await readPage(productUrl));
  const profiles: PostProfiles = {};
  await Promise.all(Object.values(accounts).map(async (account) => {
    profiles[account.net] = await publicProfile(account).catch(() => undefined);
  }));
  return profiles;
}

// Share one lookup across all the stories for this product, including older runs.
export const postProfiles = cache((productUrl: string) => websiteProfiles(productUrl).catch((): PostProfiles => ({})));
