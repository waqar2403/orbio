// Copies local runs (data/runs/*.json) into Supabase through the Data API.
// Run with: npm run db:import
// Needs SUPABASE_URL and SUPABASE_SECRET_KEY in .env.local, and supabase/runs-data-api.sql run once in the SQL Editor.
// Safe to run again: runs are upserted by id, so the local copy wins.
import fs from "node:fs";
import path from "node:path";

const url = process.env.SUPABASE_URL?.replace(/\/+$/, "");
const key = process.env.SUPABASE_SECRET_KEY;
if (!url || !key) {
  console.error("Add SUPABASE_URL and SUPABASE_SECRET_KEY to .env.local first.");
  process.exit(1);
}

const dir = path.join("data", "runs");
const files = fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => f.endsWith(".json")) : [];

for (const f of files) {
  const run = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
  if (!/^[a-z0-9-]+$/.test(run?.id ?? "") || `${run.id}.json` !== f) throw new Error(`Invalid run in ${path.join(dir, f)}`);
  const res = await fetch(`${url}/rest/v1/runs?on_conflict=id`, {
    method: "POST",
    headers: {
      apikey: key,
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
      Prefer: "resolution=merge-duplicates,return=minimal",
    },
    body: JSON.stringify({
      id: run.id,
      status: run.status,
      created_at: new Date(run.createdAt).toISOString(),
      updated_at: new Date().toISOString(),
      data: run,
    }),
  });
  if (!res.ok) {
    const text = await res.text();
    console.error(/PGRST205/.test(text) ? "The runs table doesn't exist yet. Run supabase/runs-data-api.sql in the Supabase SQL Editor first." : `${res.status} ${text}`);
    process.exit(1);
  }
  console.log(`run ${run.id} (${run.status})`);
}

console.log(`Imported ${files.length} runs.`);
