import { hostname } from "./format";
import type { Run } from "./types";

export type RunRow = Pick<Run, "id" | "status" | "createdAt" | "credits" | "sample"> & {
  name: string;
  feature: string;
  url: string;
  conversations: number;
  stories: number;
  posts: number;
};

export function toRow(r: Run): RunRow {
  return {
    id: r.id,
    status: r.status,
    createdAt: r.createdAt,
    credits: r.credits,
    sample: r.sample,
    name: r.brief?.name ?? hostname(r.input.productUrl),
    feature: r.input.feature,
    url: r.input.productUrl,
    conversations: r.evidence?.length ?? 0,
    stories: r.stories?.length ?? 0,
    posts: (r.posts ?? []).filter((p) => !p.rejected).length,
  };
}

