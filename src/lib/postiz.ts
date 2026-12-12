// Postiz public API: list connected channels, upload the image card, create a draft or scheduled post.
const BASE = process.env.POSTIZ_API_URL || "https://api.postiz.com/public/v1";

export type Integration = { id: string; name: string; identifier: string; disabled?: boolean; profile?: string };

function key() {
  const k = process.env.POSTIZ_API_KEY;
  if (!k) throw new Error("POSTIZ_API_KEY is not set in .env.local");
  return k;
}

async function call<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { Authorization: key(), ...(init.headers ?? {}) },
    signal: AbortSignal.timeout(60_000),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Postiz ${path} failed (${res.status}): ${text.slice(0, 200)}`);
  return (text ? JSON.parse(text) : {}) as T;
}

export const postizConfigured = () => !!process.env.POSTIZ_API_KEY;

export function listIntegrations() {
  return call<Integration[]>("/integrations");
}

export async function uploadFile(data: ArrayBuffer, name: string, type = "image/png") {
  const form = new FormData();
  form.append("file", new Blob([data], { type }), name);
  return call<{ id: string; path: string }>("/upload", { method: "POST", body: form });
}

export async function createPost(opts: {
  integration: Integration;
  content: string;
  media?: { id: string; path: string }[];
  carousel?: boolean;
  type: "draft" | "schedule";
  date: string;
}) {
  const provider = opts.integration.identifier;
  const settings: Record<string, unknown> =
    provider === "x"
      ? { __type: "x", who_can_reply_post: "everyone" }
      : provider === "linkedin" || provider === "linkedin-page"
        ? { __type: provider, post_as_images_carousel: !!opts.carousel }
        : { __type: provider };
  return call<{ postId: string; integration: string }[]>("/posts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: opts.type,
      date: opts.date,
      shortLink: false,
      tags: [],
      posts: [
        {
          integration: { id: opts.integration.id },
          value: [{ content: opts.content, image: opts.media ?? [] }],
          settings,
        },
      ],
    }),
  });
}
