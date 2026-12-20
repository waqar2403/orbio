import "server-only";
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import { hasSupabase, sb, SupabaseError } from "./supabase";
import type { Run } from "./types";

// Where runs live, in this order:
// 1. Postgres, when DATABASE_URL is set (orbio.runs, supabase/migrations).
// 2. Supabase's Data API, when SUPABASE_URL and SUPABASE_SECRET_KEY are set (public.runs, supabase/runs-data-api.sql).
// 3. JSON files in ./data/runs.

const DIR = path.join(process.cwd(), "data", "runs");
const valid = (id: string) => /^[a-z0-9-]+$/.test(id);
const globalForDatabase = globalThis as typeof globalThis & { orbioPool?: Pool };

function database() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) return undefined;
  if (!globalForDatabase.orbioPool) {
    const pool = new Pool({ connectionString, ssl: true, max: 4, connectionTimeoutMillis: 5000 });
    pool.on("error", (error) => console.error("Idle database connection failed", error.message));
    globalForDatabase.orbioPool = pool;
  }
  return globalForDatabase.orbioPool;
}

function file(id: string) {
  if (!valid(id)) throw new Error("bad run id");
  return path.join(DIR, `${id}.json`);
}

function saveLocalRun(run: Run) {
  fs.mkdirSync(DIR, { recursive: true });
  const target = file(run.id);
  const tmp = target + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(run, null, 2));
  fs.renameSync(tmp, target);
}

function loadLocalRun(id: string): Run | null {
  try {
    return JSON.parse(fs.readFileSync(file(id), "utf8")) as Run;
  } catch {
    return null;
  }
}

// ---------- Supabase Data API ----------

const TABLE = "/rest/v1/runs";
const JSON_BODY = { "Content-Type": "application/json" };

// Every write moves updated_at forward, so a guarded write can tell when someone else wrote first.
const nextStamp = (previous?: string) => new Date(Math.max(Date.now(), previous ? Date.parse(previous) + 1 : 0)).toISOString();
const fields = (run: Run, previous?: string) => ({ status: run.status, updated_at: nextStamp(previous), data: run });

async function rows<T>(query: string): Promise<T[]> {
  return (await (await sb(`${TABLE}?${query}`, { timeoutMs: 30_000 })).json()) as T[];
}

// Runs a write and returns how many rows it touched.
async function write(query: string, init: RequestInit) {
  const res = await sb(`${TABLE}?${query}&select=id`, { ...init, headers: { ...JSON_BODY, Prefer: "return=representation" } });
  return ((await res.json()) as unknown[]).length;
}

// Runs are large (a finished run is about 150 KB) and every page lists them. The server keeps the
// last copy of each run it read, keyed by updated_at, which every write moves forward. Callers get
// their own copy, so changing one can't change the cache.
const copies = new Map<string, { at: string; data: Run }>();

const api = {
  async create(run: Run) {
    try {
      await sb(TABLE, {
        method: "POST",
        headers: { ...JSON_BODY, Prefer: "return=minimal" },
        body: JSON.stringify({ id: run.id, created_at: new Date(run.createdAt).toISOString(), ...fields(run) }),
      });
    } catch (e) {
      if (e instanceof SupabaseError && e.code === "23505") throw new Error("Run already exists");
      throw e;
    }
  },
  async save(run: Run) {
    // As with Postgres: only a run that is still running takes progress writes.
    const n = await write(`id=eq.${run.id}&status=eq.running`, { method: "PATCH", body: JSON.stringify(fields(run)) });
    if (n !== 1) throw new Error("The research run is no longer active");
  },
  // Pages read a run by asking only for its updated_at, and download it again only when that moved.
  async load(id: string) {
    const [head] = await rows<{ updated_at: string }>(`id=eq.${id}&select=updated_at`);
    if (!head) return void copies.delete(id), null;
    const copy = copies.get(id);
    if (copy?.at === head.updated_at) return structuredClone(copy.data);
    const [row] = await rows<{ data: Run; updated_at: string }>(`id=eq.${id}&select=data,updated_at`);
    if (!row) return null;
    copies.set(id, { at: row.updated_at, data: row.data });
    return structuredClone(row.data);
  },
  async exists(id: string) {
    return (await rows(`id=eq.${id}&select=id`)).length > 0;
  },
  async list() {
    const heads = await rows<{ id: string; updated_at: string }>("select=id,updated_at&order=created_at.desc,id.asc");
    const changed = heads.filter((h) => copies.get(h.id)?.at !== h.updated_at).map((h) => h.id);
    for (let i = 0; i < changed.length; i += 20) {
      const batch = changed.slice(i, i + 20).join(",");
      for (const row of await rows<{ id: string; data: Run; updated_at: string }>(`id=in.(${batch})&select=id,data,updated_at`)) {
        copies.set(row.id, { at: row.updated_at, data: row.data });
      }
    }
    const live = new Set(heads.map((h) => h.id));
    for (const id of copies.keys()) if (!live.has(id)) copies.delete(id);
    return heads.flatMap((h) => {
      const copy = copies.get(h.id);
      return copy ? [structuredClone(copy.data)] : [];
    });
  },
  // Read, change, then write only if nobody wrote in between. If someone did, start again.
  async change<T>(id: string, change: (run: Run) => RunChange<T>): Promise<T | null> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const [row] = await rows<{ data: Run; updated_at: string }>(`id=eq.${id}&select=data,updated_at`);
      if (!row) return null;
      const { result, action } = change(row.data);
      if (!action) return result;
      const guard = `id=eq.${id}&updated_at=eq.${encodeURIComponent(row.updated_at)}`;
      const n =
        action === "delete"
          ? await write(guard, { method: "DELETE" })
          : await write(guard, { method: "PATCH", body: JSON.stringify(fields(row.data, row.updated_at)) });
      if (n === 1) return result;
    }
    throw new Error("This run kept changing while saving. Try again.");
  },
};

// ---------- public API ----------

// A host can stop a run partway (Vercel ends a function after its time limit). A run still "running" after
// its deadline, or after 20 minutes when it has none, was stopped: show it as failed, not running forever.
const STALE_MS = 20 * 60 * 1000;
function settle(run: Run): Run {
  const end = run.deadline ? run.deadline + 30_000 : run.createdAt + STALE_MS;
  if (run.status === "running" && Date.now() > end) {
    run.status = "failed";
    run.error = `The run stopped before it finished. Try again${run.input.depth === "quick" ? "" : ", or pick Quick for a shorter run"}.`;
  }
  return run;
}

export async function createRun(run: Run) {
  const db = database();
  if (!db && hasSupabase()) return api.create(run);
  if (!db) {
    if (fs.existsSync(file(run.id))) throw new Error("Run already exists");
    saveLocalRun(run);
    return;
  }
  await db.query("insert into orbio.runs (id, payload) values ($1, $2)", [run.id, run]);
}

export async function saveRun(run: Run) {
  const db = database();
  if (!db && hasSupabase()) return api.save(run);
  if (!db) {
    saveLocalRun(run);
    return;
  }
  const result = await db.query(
    "update orbio.runs set payload = $2 where id = $1 and payload->>'status' = 'running'",
    [run.id, JSON.stringify(run)],
  );
  if (result.rowCount !== 1) throw new Error("The research run is no longer active");
}

export async function loadRun(id: string): Promise<Run | null> {
  if (!valid(id)) return null;
  const db = database();
  if (!db && hasSupabase()) return api.load(id).then((r) => r && settle(r));
  if (!db) {
    const r = loadLocalRun(id);
    return r && settle(r);
  }
  const { rows } = await db.query<{ payload: Run }>("select payload from orbio.runs where id = $1", [id]);
  return rows[0]?.payload ? settle(rows[0].payload) : null;
}

export async function runExists(id: string): Promise<boolean> {
  if (!valid(id)) return false;
  const db = database();
  if (!db && hasSupabase()) return api.exists(id);
  if (!db) return fs.existsSync(file(id));
  const result = await db.query("select 1 from orbio.runs where id = $1", [id]);
  return result.rowCount === 1;
}

export async function listRuns(): Promise<Run[]> {
  return (await listStoredRuns()).map(settle);
}

async function listStoredRuns(): Promise<Run[]> {
  const db = database();
  if (!db && hasSupabase()) return api.list();
  if (db) {
    const { rows } = await db.query<{ payload: Run }>("select payload from orbio.runs order by created_at desc, id");
    return rows.map(({ payload }) => payload);
  }
  try {
    return fs
      .readdirSync(DIR)
      .filter((f) => f.endsWith(".json"))
      .map((f) => loadLocalRun(f.slice(0, -5)))
      .filter((r): r is Run => !!r)
      .sort((a, b) => b.createdAt - a.createdAt);
  } catch {
    return [];
  }
}

type RunChange<T> = { result: T; action?: "save" | "delete" };

export async function changeRun<T>(id: string, apply: (run: Run) => RunChange<T>): Promise<T | null> {
  if (!valid(id)) return null;
  const change = (run: Run) => apply(settle(run));
  const db = database();
  if (!db && hasSupabase()) return api.change(id, change);
  if (!db) {
    const run = loadLocalRun(id);
    if (!run) return null;
    const { result, action } = change(run);
    if (action === "save") saveLocalRun(run);
    if (action === "delete") fs.unlinkSync(file(id));
    return result;
  }

  const client = await db.connect();
  let discard: Error | undefined;
  try {
    await client.query("begin");
    const { rows } = await client.query<{ payload: Run }>(
      "select payload from orbio.runs where id = $1 for update",
      [id],
    );
    const run = rows[0]?.payload;
    const update = run ? change(run) : null;
    if (update?.action === "save") await client.query("update orbio.runs set payload = $2 where id = $1", [id, run]);
    if (update?.action === "delete") await client.query("delete from orbio.runs where id = $1", [id]);
    await client.query("commit");
    return update?.result ?? null;
  } catch (error) {
    try {
      await client.query("rollback");
    } catch (rollbackError) {
      discard = rollbackError as Error;
    }
    throw error;
  } finally {
    client.release(discard);
  }
}
