import type { Depth, Run } from "./types";

// Vercel ends a request after a fixed time: 300 seconds on Hobby, up to 800 on Pro. On Render a run may
// take 15 minutes, which a full Standard run and nearly all of a Deep one fit in. A plain server has no
// limit. RUN_TIME_LIMIT (seconds) overrides it; on Vercel keep it in step with maxDuration in api/runs/route.ts.
export const LIMIT = Number(process.env.RUN_TIME_LIMIT) || (process.env.VERCEL ? 300 : process.env.RENDER ? 900 : 0);

// When work that starts now has to be finished. Undefined when the host sets no limit.
export const deadline = () => (LIMIT ? Date.now() + LIMIT * 1000 : undefined);

// Every depth runs under a limit, but under 800 seconds only Quick does all of its work, so it is the default there.
export const DEFAULT_DEPTH: Depth = LIMIT && LIMIT < 800 ? "quick" : "standard";

// Under a time limit, research gets the first third of it and judging, writing and checking the rest.
// The searches a Quick run makes always run; extra searches and full reads stop at this point.
export const researchEnd = (run: Run) => (run.deadline ? run.createdAt + (run.deadline - run.createdAt) / 3 : undefined);

// Waits for work until a set time, then gives up on it with "no time left". With no time set, it just waits.
export function before<T>(at: number | undefined, work: Promise<T>): Promise<T> {
  if (!at) return work;
  let timer: ReturnType<typeof setTimeout>;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error("no time left")), Math.max(0, at - Date.now()));
  });
  return Promise.race([work, late]).finally(() => clearTimeout(timer));
}
