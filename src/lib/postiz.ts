import type { DemoDelivery, MediaKind, Net, Run } from "./types";

// The hackathon build has no live provider or credentials. Each network gets one
// simulated destination, scoped to the research run and story when saving.
export const channels = {
  x: { id: "demo-x", identifier: "x", name: "X" },
  linkedin: { id: "demo-linkedin", identifier: "linkedin", name: "LinkedIn" },
} as const;

export const mediaNames: Record<MediaKind, string> = {
  quote: "Quote image",
  proof: "Proof image",
  carousel: "Carousel",
  video: "Video",
};

export function deliveryKey(storyId: string, net: Net) {
  return `${storyId}:${channels[net].id}`;
}

export function deliveryFor(run: Run, storyId: string, net: Net) {
  const entry = run.postiz?.[deliveryKey(storyId, net)];
  return entry && "net" in entry && entry.net === net ? entry : undefined;
}

// Deriving the transition from the saved time also works while the app is closed.
export function deliveryStatus(entry: DemoDelivery, now: number) {
  if (entry.status === "scheduled" && entry.publishAt && entry.publishAt <= now) return "published";
  return entry.status;
}
