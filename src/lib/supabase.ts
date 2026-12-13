import "server-only";

// A small client for Supabase's Data API (PostgREST) over fetch.
// Server only. It uses the secret key, which bypasses row level security.

export const hasSupabase = () => !!(process.env.SUPABASE_URL && process.env.SUPABASE_SECRET_KEY);

export class SupabaseError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
  ) {
    super(message);
  }
}

export async function sb(path: string, init: RequestInit & { timeoutMs?: number } = {}) {
  const url = process.env.SUPABASE_URL?.replace(/\/+$/, "");
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!url || !key) throw new Error("Add SUPABASE_URL and SUPABASE_SECRET_KEY to .env.local");
  const { timeoutMs = 20_000, headers, ...rest } = init;
  const res = await fetch(url + path, {
    ...rest,
    headers: { apikey: key, Authorization: `Bearer ${key}`, ...headers },
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    let message = res.statusText;
    let code: string | undefined;
    try {
      const j = await res.json();
      message = j.message ?? message;
      code = j.code;
    } catch {
      // not JSON
    }
    throw new SupabaseError(`Supabase ${res.status}: ${message}`, res.status, code);
  }
  return res;
}
