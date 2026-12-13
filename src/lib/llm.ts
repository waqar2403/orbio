import type { z } from "zod";
import { MODEL as CLAUDE_MODEL, structured as structuredClaude, type Usage } from "./claude";
import { DEEPSEEK, QWEN, structuredChat } from "./chat-api";

// Picks the writing model: Claude when ANTHROPIC_API_KEY is set, then Qwen, then DeepSeek.
export type Provider = { id: "claude" | "qwen" | "deepseek"; name: string; model: string };

export function provider(): Provider | null {
  if (process.env.ANTHROPIC_API_KEY) return { id: "claude", name: "Claude", model: CLAUDE_MODEL };
  if (QWEN.key()) return { id: "qwen", name: "Qwen", model: QWEN.model };
  if (DEEPSEEK.key()) return { id: "deepseek", name: "DeepSeek", model: DEEPSEEK.model };
  return null;
}

type Opts<S extends z.ZodType> = { system: string; user: string; schema: S; effort?: "low" | "medium" | "high"; maxTokens?: number };

export async function structured<S extends z.ZodType>(opts: Opts<S>): Promise<{ data: z.infer<S>; usage: Usage }> {
  const p = provider();
  if (!p) throw new Error("No model key: add QWEN_API_KEY, DEEPSEEK_API_KEY or ANTHROPIC_API_KEY to .env.local");
  if (p.id === "claude") return structuredClaude(opts);
  if (p.id === "deepseek") return structuredChat(DEEPSEEK, opts);
  try {
    return await structuredChat(QWEN, opts);
  } catch (e) {
    // Qwen runs on limited credits: when a call fails, DeepSeek does this step instead.
    if (!DEEPSEEK.key()) throw e;
    console.warn(`Qwen failed, DeepSeek takes this step: ${(e as Error).message}`);
    return structuredChat(DEEPSEEK, opts);
  }
}
