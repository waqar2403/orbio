import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { Client } from "pg";

const runsDirectory = new URL("../data/runs/", import.meta.url);
const migration = new URL("../supabase/migrations/20261213000000_create_runs.sql", import.meta.url);

async function localRuns() {
  const files = await readdir(runsDirectory, { withFileTypes: true }).catch((error) => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const runs = [];
  for (const file of files) {
    if (!file.isFile() || !file.name.endsWith(".json")) continue;
    const id = file.name.slice(0, -5);
    const payload = await readFile(new URL(encodeURIComponent(file.name), runsDirectory), "utf8");
    const run = JSON.parse(payload);
    if (!/^[a-z0-9-]+$/.test(id) || run?.id !== id || !Number.isSafeInteger(run?.createdAt)) {
      throw new Error(`Invalid run in ${join("data", "runs", file.name)}`);
    }
    runs.push({ id, payload });
  }
  return runs;
}

async function migrate() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) throw new Error("Set DATABASE_URL in .env.local before migrating runs");
  const runs = await localRuns();
  const schema = await readFile(migration, "utf8");
  const client = new Client({ connectionString, ssl: true, connectionTimeoutMillis: 5000 });
  try {
    await client.connect();
    await client.query("begin");
    await client.query("select pg_advisory_xact_lock(4785064161973320039)");
    await client.query(schema);
    let imported = 0;
    for (const { id, payload } of runs) {
      const result = await client.query(
        "insert into orbio.runs (id, payload) values ($1, $2) on conflict (id) do nothing",
        [id, payload],
      );
      imported += result.rowCount;
    }
    await client.query("commit");
    console.log(`Imported ${imported} local runs. Skipped ${runs.length - imported} existing IDs.`);
  } finally {
    await client.end();
  }
}

migrate().catch((error) => {
  console.error(`Run migration failed. ${error.message}`);
  process.exitCode = 1;
});
