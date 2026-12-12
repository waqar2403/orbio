import fs from "node:fs";
import path from "node:path";
import type { Run } from "./types";

// Runs are JSON files in ./data/runs, one per run.
const DIR = path.join(process.cwd(), "data", "runs");

function file(id: string) {
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error("bad run id");
  return path.join(DIR, `${id}.json`);
}

export function saveRun(run: Run) {
  fs.mkdirSync(DIR, { recursive: true });
  const tmp = file(run.id) + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(run, null, 2));
  fs.renameSync(tmp, file(run.id));
}

export function loadRun(id: string): Run | null {
  try {
    return JSON.parse(fs.readFileSync(file(id), "utf8")) as Run;
  } catch {
    return null;
  }
}

export function runExists(id: string): boolean {
  try {
    return fs.existsSync(file(id));
  } catch {
    return false;
  }
}

export function listRuns(): Run[] {
  try {
    return fs
      .readdirSync(DIR)
      .filter((f) => f.endsWith(".json"))
      .map((f) => loadRun(f.slice(0, -5)))
      .filter((r): r is Run => !!r)
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

export function deleteRun(id: string) {
  try {
    fs.unlinkSync(file(id));
    return true;
  } catch {
    return false;
  }
}
