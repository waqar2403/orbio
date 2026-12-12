import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";

export const MODEL = "claude-opus-5-5";

let client: Anthropic | null = null;
function getClient(): Anthropic {
  if (!client) client = new Anthropic(); // reads ANTHROPIC_API_KEY
  return client;
}

export type Usage = { inputTokens: number; outputTokens: number };

// One structured call: Claude must return JSON matching the Zod schema.
// Server-side fallbacks are on, so a safety decline is retried on another model.
export async function structured<S extends z.ZodType>(opts: {
  system: string;
  user: string;
  schema: S;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
}): Promise<{ data: z.infer<S>; usage: Usage }> {
  const res = await getClient().beta.messages.parse({
    model: MODEL,
    max_tokens: opts.maxTokens ?? 16000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    thinking: { type: "adaptive" },
    output_config: {
      effort: opts.effort ?? "medium",
      format: betaZodOutputFormat(opts.schema),
    },
    system: opts.system,
    messages: [{ role: "user", content: opts.user }],
  });
  if (res.stop_reason === "refusal") {
    throw new Error("Claude declined this step. Try a different product or wording.");
  }
  if (res.stop_reason === "max_tokens") {
    throw new Error("Claude ran out of output space on this step.");
  }
  if (!res.parsed_output) throw new Error("Claude's answer didn't match the expected format.");
  return {
    data: res.parsed_output as z.infer<S>,
    usage: { inputTokens: res.usage.input_tokens, outputTokens: res.usage.output_tokens },
  };
}
