import "server-only";
import { getSession, owns } from "./auth";
import { listRuns, loadRun } from "./store";
import type { Run } from "./types";

// Every page and route reads runs through these, so people only see their own.

export async function visibleRuns(): Promise<Run[]> {
  const s = await getSession();
  if (!s) return [];
  return (await listRuns()).filter((r) => owns(s, r));
}

export async function readRun(id: string): Promise<Run | null> {
  const s = await getSession();
  if (!s) return null;
  const run = await loadRun(id);
  return run && owns(s, run) ? run : null;
}
