import "server-only";
import type { PostizAccount, PostizChannel } from "./user-settings";
import type { Net } from "./types";

// The Postiz public API, with the account's own key: list channels, upload an image, create a post.
// Postiz Cloud by default; a self-hosted Postiz passes its own API address.
const CLOUD = "https://api.postiz.com/public/v1";

async function call<T>(account: Pick<PostizAccount, "key" | "url">, path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${(account.url || CLOUD).replace(/\/+$/, "")}${path}`, {
    ...init,
    headers: { Authorization: account.key, ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(60_000),
  });
  const text = await res.text();
  if (res.status === 401 || res.status === 403) throw new Error("Postiz didn't accept this API key.");
  if (!res.ok) throw new Error(`Postiz answered ${res.status}: ${text.slice(0, 160)}`);
  return (text ? JSON.parse(text) : {}) as T;
}

export async function listChannels(account: Pick<PostizAccount, "key" | "url">): Promise<PostizChannel[]> {
  const list = await call<{ id: string; name: string; identifier: string; picture?: string; disabled?: boolean }[]>(account, "/integrations");
  return list.filter((c) => !c.disabled).map(({ id, name, identifier, picture }) => ({ id, name, identifier, picture }));
}

// X posts go to an "x" channel; LinkedIn posts to a personal or company LinkedIn channel.
export const channelFor = (account: PostizAccount, net: Net) =>
  account.channels.find((c) => (net === "x" ? c.identifier === "x" : c.identifier === "linkedin" || c.identifier === "linkedin-page"));

export async function uploadImage(account: PostizAccount, data: ArrayBuffer, name: string) {
  const form = new FormData();
  form.append("file", new Blob([data], { type: "image/png" }), name);
  return call<{ id: string; path: string }>(account, "/upload", { method: "POST", body: form });
}

export async function createPost(
  account: PostizAccount,
  opts: { channel: PostizChannel; content: string; images: { id: string; path: string }[]; type: "draft" | "schedule" | "now"; date: string },
) {
  const p = opts.channel.identifier;
  const settings: Record<string, unknown> = p === "x" ? { __type: "x", who_can_reply_post: "everyone" } : { __type: p, post_as_images_carousel: false };
  return call<{ postId: string; integration: string }[]>(account, "/posts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: opts.type,
      date: opts.date,
      shortLink: false,
      tags: [],
      posts: [{ integration: { id: opts.channel.id }, value: [{ content: opts.content, image: opts.images }], settings }],
    }),
  });
}
