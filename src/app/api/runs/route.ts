import { provider } from "@/lib/llm";
import { after, connection, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { newRun, runPipeline } from "@/lib/pipeline";
import { createRun, listRuns } from "@/lib/store";
import type { Depth } from "@/lib/types";

export const maxDuration = 800;

export async function GET() {
  await connection();
  const runs = (await listRuns()).map((r) => ({
    id: r.id,
    createdAt: r.createdAt,
    status: r.status,
    name: r.brief?.name ?? r.input.productUrl,
    feature: r.input.feature,
    stories: r.stories?.length ?? 0,
  }));
  return NextResponse.json({ runs });
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const productUrl = String(body.productUrl ?? "").trim();
  const docsUrl = String(body.docsUrl ?? "").trim();
  const feature = String(body.feature ?? "").trim();
  const buyer = String(body.buyer ?? "").trim();
  const depth: Depth = ["quick", "standard", "deep"].includes(body.depth) ? body.depth : "standard";
  const isUrl = (u: string) => /^https?:\/\/\S+\.\S+/.test(u);
  if (!isUrl(productUrl)) return NextResponse.json({ error: "Enter the product's web address, starting with https://" }, { status: 400 });
  if (docsUrl && !isUrl(docsUrl)) return NextResponse.json({ error: "The docs link must start with https://" }, { status: 400 });
  if (feature.length < 3) return NextResponse.json({ error: "Say which feature to promote." }, { status: 400 });
  if (buyer.length < 3) return NextResponse.json({ error: "Say who the buyer is." }, { status: 400 });
  if (!provider()) return NextResponse.json({ error: "Add DEEPSEEK_API_KEY or ANTHROPIC_API_KEY to .env.local" }, { status: 500 });

  const id = randomUUID().slice(0, 8);
  const run = newRun(id, { productUrl, docsUrl: docsUrl || undefined, feature, buyer, depth });
  run.model = `${provider()!.name} (${provider()!.model})`;
  await createRun(run);
  after(() => runPipeline(run));
  return NextResponse.json({ id });
}
