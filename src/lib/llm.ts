import type { z } from "zod";
import { MODEL as CLAUDE_MODEL, structured as structuredClaude, type Usage } from "./claude";
import { DEEPSEEK_MODEL, structuredDeepSeek } from "./deepseek";

// Picks the writing model: Claude when ANTHROPIC_API_KEY is set, otherwise DeepSeek.
export type Provider = { id: "claude" | "deepseek"; name: string; model: string };

export function provider(): Provider | null {
  if (process.env.ANTHROPIC_API_KEY) return { id: "claude", name: "Claude", model: CLAUDE_MODEL };
  if (process.env.DEEPSEEK_API_KEY) return { id: "deepseek", name: "DeepSeek", model: DEEPSEEK_MODEL };
  return null;
}

export function structured<S extends z.ZodType>(opts: {
  system: string;
  user: string;
  schema: S;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
}): Promise<{ data: z.infer<S>; usage: Usage }> {
  const p = provider();
  if (!p) throw new Error("No model key: add DEEPSEEK_API_KEY or ANTHROPIC_API_KEY to .env.local");
  return p.id === "claude" ? structuredClaude(opts) : structuredDeepSeek(opts);
}
