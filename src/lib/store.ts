import "server-only";
import fs from "node:fs";
import path from "node:path";
import { Pool } from "pg";
import type { Run } from "./types";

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

export async function createRun(run: Run) {
  const db = database();
  if (!db) {
    if (fs.existsSync(file(run.id))) throw new Error("Run already exists");
    saveLocalRun(run);
    return;
  }
  await db.query("insert into orbio.runs (id, payload) values ($1, $2)", [run.id, run]);
}

export async function saveRun(run: Run) {
  const db = database();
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
  if (!db) return loadLocalRun(id);
  const { rows } = await db.query<{ payload: Run }>("select payload from orbio.runs where id = $1", [id]);
  return rows[0]?.payload ?? null;
}

export async function runExists(id: string): Promise<boolean> {
  if (!valid(id)) return false;
  const db = database();
  if (!db) return fs.existsSync(file(id));
  const result = await db.query("select 1 from orbio.runs where id = $1", [id]);
  return result.rowCount === 1;
}

export async function listRuns(): Promise<Run[]> {
  const db = database();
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

export async function changeRun<T>(id: string, change: (run: Run) => RunChange<T>): Promise<T | null> {
  if (!valid(id)) return null;
  const db = database();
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
