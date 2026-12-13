import { z } from "zod";
import type { Usage } from "./claude";

// OpenAI-style chat completions with JSON output, for Qwen (through ModelScope) and DeepSeek.
// The reply is validated against the same Zod schema the Claude path uses; on a mismatch we
// send the error back and ask again.
type Effort = "low" | "medium" | "high";
export type ChatApi = { name: string; url: string; key: () => string | undefined; model: string; extra: (effort: Effort) => object };

// Left alone, Qwen thinks about twice as long as DeepSeek on the same step. A cap per effort keeps
// each step quick: a writing call went from 90 s to 13 s with no change in the JSON it returned.
const QWEN_THINKING: Record<Effort, number> = { low: 1500, medium: 3000, high: 6000 };

export const QWEN: ChatApi = {
  name: "Qwen",
  url: `${(process.env.QWEN_BASE_URL || "https://api-inference.modelscope.ai/v1").replace(/\/+$/, "")}/chat/completions`,
  key: () => process.env.QWEN_API_KEY,
  model: process.env.QWEN_MODEL || "Qwen-Ambassador/Qwen3.8-Flash-Next",
  extra: (effort) => ({ enable_thinking: true, thinking_budget: QWEN_THINKING[effort] }),
};

export const DEEPSEEK: ChatApi = {
  name: "DeepSeek",
  url: "https://api.deepseek.com/chat/completions",
  key: () => process.env.DEEPSEEK_API_KEY,
  model: process.env.DEEPSEEK_MODEL || "deepseek-v4-pro",
  extra: (effort) => ({ thinking: { type: "enabled" }, reasoning_effort: effort === "low" ? "low" : "high" }),
};

type Msg = { role: "system" | "user" | "assistant"; content: string };

// Streams the reply so long thinking never trips Node's 300 s fetch timeouts.
async function complete(api: ChatApi, messages: Msg[], effort: Effort, maxTokens: number) {
  const res = await fetch(api.url, {
    method: "POST",
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${api.key()}` },
    body: JSON.stringify({
      model: api.model,
      messages,
      response_format: { type: "json_object" },
      ...api.extra(effort),
      max_tokens: maxTokens,
      stream: true,
      stream_options: { include_usage: true },
    }),
    signal: AbortSignal.timeout(900_000),
  });
  if (!res.ok || !res.body) throw new Error(`${api.name} failed (${res.status}): ${(await res.text()).slice(0, 200)}`);
  let content = "";
  let finish = "";
  const usage = { inputTokens: 0, outputTokens: 0 };
  const decoder = new TextDecoder();
  let buf = "";
  for await (const chunk of res.body as unknown as AsyncIterable<Uint8Array>) {
    buf += decoder.decode(chunk, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      const payload = line.slice(5).trim();
      if (payload === "[DONE]") continue;
      try {
        const ev = JSON.parse(payload);
        const choice = ev.choices?.[0];
        if (choice?.delta?.content) content += choice.delta.content;
        if (choice?.finish_reason) finish = choice.finish_reason;
        if (ev.usage) {
          usage.inputTokens = ev.usage.prompt_tokens ?? 0;
          usage.outputTokens = ev.usage.completion_tokens ?? 0;
        }
      } catch {
        // keep-alive or partial line: ignore
      }
    }
  }
  return { content, finish, usage };
}

export async function structuredChat<S extends z.ZodType>(api: ChatApi, opts: {
  system: string;
  user: string;
  schema: S;
  effort?: "low" | "medium" | "high";
  maxTokens?: number;
}): Promise<{ data: z.infer<S>; usage: Usage }> {
  const schema = JSON.stringify(z.toJSONSchema(opts.schema));
  const messages: Msg[] = [
    {
      role: "system",
      content: `${opts.system}\n\nReply with one JSON object only, no prose. It must match this JSON Schema exactly (every required field, the right types):\n${schema}`,
    },
    { role: "user", content: opts.user },
  ];
  const effort = opts.effort ?? "medium";
  const max = Math.max(opts.maxTokens ?? 16000, 16000) * 2; // thinking tokens count toward max_tokens
  const usage: Usage = { inputTokens: 0, outputTokens: 0 };
  let lastError = "";
  for (let attempt = 0; attempt < 3; attempt++) {
    const r = await complete(api, messages, effort, max);
    usage.inputTokens += r.usage.inputTokens;
    usage.outputTokens += r.usage.outputTokens;
    if (r.finish === "length") throw new Error(`${api.name} ran out of output space on this step.`);
    if (!r.content.trim()) {
      lastError = "The reply was empty.";
      continue;
    }
    let parsed: unknown;
    try {
      parsed = JSON.parse(r.content);
    } catch {
      lastError = "The reply was not valid JSON.";
      messages.push({ role: "assistant", content: r.content }, { role: "user", content: `${lastError} Send the full JSON object again.` });
      continue;
    }
    const check = opts.schema.safeParse(parsed);
    if (check.success) return { data: check.data as z.infer<S>, usage };
    lastError = z.prettifyError(check.error).slice(0, 1500);
    messages.push(
      { role: "assistant", content: r.content },
      { role: "user", content: `That JSON doesn't match the schema:\n${lastError}\nFix these problems and send the complete JSON object again.` },
    );
  }
  throw new Error(`${api.name}'s answer didn't match the expected format. ${lastError}`.trim());
}
