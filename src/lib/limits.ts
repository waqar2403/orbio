import type { Depth } from "./types";

// Vercel ends a request after a fixed time: 300 seconds on Hobby, up to 800 on Pro. A plain server has
// no limit. RUN_TIME_LIMIT (seconds) overrides it; keep it in step with maxDuration in api/runs/route.ts.
const LIMIT = Number(process.env.RUN_TIME_LIMIT) || (process.env.VERCEL ? 300 : 0);

// When work that starts now has to be finished. Undefined when the host sets no limit.
export const deadline = () => (LIMIT ? Date.now() + LIMIT * 1000 : undefined);

// Depths that finish in time here. Runs so far took up to 5 minutes (Quick), 11 (Standard) and 18 (Deep).
export const DEPTHS_HERE: Depth[] = !LIMIT || LIMIT >= 1800 ? ["quick", "standard", "deep"] : LIMIT >= 800 ? ["quick", "standard"] : ["quick"];
export const DEFAULT_DEPTH: Depth = DEPTHS_HERE.includes("standard") ? "standard" : "quick";
