import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";

/**
 * One way to ask Claude for structured JSON, used by brand extraction and the idea engine.
 * OpenRouter when OPENROUTER_API_KEY is set, otherwise the Anthropic API directly (an API key or
 * an `ant auth login` profile). Same model, prompt and output schema either way. Streams under
 * the hood so long generations don't hit HTTP timeouts.
 */
export const MODEL = { openrouter: "anthropic/claude-opus-5.5", anthropic: "claude-opus-5-5" } as const;
export type Provider = keyof typeof MODEL;

export function provider(): Provider | null {
  if (process.env.OPENROUTER_API_KEY) return "openrouter";
  if (process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN) return "anthropic";
  return null;
}

export class AiError extends Error {}

export interface AskImage {
  mediaType: "image/jpeg" | "image/png" | "image/webp" | "image/gif";
  data: string;
}

export interface AskOptions<S extends z.ZodObject> {
  schema: S;
  /** Long, stable instructions: cached between calls. */
  system: string;
  user: string;
  /** Images to look at, sent before the text (base64, no data: prefix). */
  images?: AskImage[];
  effort?: "low" | "medium" | "high" | "xhigh" | "max";
  onProgress?: (chars: number) => void;
  signal?: AbortSignal;
  /** Shown to the OpenRouter dashboard. */
  title?: string;
}

export async function ask<S extends z.ZodObject>(opts: AskOptions<S>): Promise<z.infer<S>> {
  const p = provider();
  if (!p) throw new AiError("Add ANTHROPIC_API_KEY (or OPENROUTER_API_KEY) to .env.local to use Brand Studio's AI features.");
  const text = p === "openrouter" ? await viaOpenRouter(opts) : await viaAnthropic(opts);
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new AiError("The model returned something that wasn't valid JSON. Try again.");
  }
  const parsed = opts.schema.safeParse(json);
  if (!parsed.success) throw new AiError(`The model returned an unexpected format (${parsed.error.issues[0]?.path.join(".")}). Try again.`);
  return parsed.data;
}

// ---------------------------------------------------------------- OpenRouter

/** The schema as strict JSON Schema: every field required, no extra keys. */
function strictSchema(schema: z.ZodObject): Record<string, unknown> {
  const tighten = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(tighten);
    if (!node || typeof node !== "object") return node;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node)) if (k !== "$schema") out[k] = tighten(v);
    if (out.type === "object" && out.properties && typeof out.properties === "object") {
      out.required = Object.keys(out.properties);
      out.additionalProperties = false;
    }
    return out;
  };
  return tighten(z.toJSONSchema(schema)) as Record<string, unknown>;
}

async function viaOpenRouter<S extends z.ZodObject>(o: AskOptions<S>): Promise<string> {
  const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    signal: o.signal,
    headers: { authorization: `Bearer ${process.env.OPENROUTER_API_KEY}`, "content-type": "application/json", "x-title": o.title ?? "Brand Studio" },
    body: JSON.stringify({
      model: MODEL.openrouter,
      stream: true,
      max_tokens: 64000,
      reasoning: { effort: o.effort ?? "high" },
      provider: { require_parameters: true },
      response_format: { type: "json_schema", json_schema: { name: "output", strict: true, schema: strictSchema(o.schema) } },
      messages: [
        { role: "system", content: [{ type: "text", text: o.system, cache_control: { type: "ephemeral" } }] },
        {
          role: "user",
          content: o.images?.length
            ? [...o.images.map((i) => ({ type: "image_url", image_url: { url: `data:${i.mediaType};base64,${i.data}` } })), { type: "text", text: o.user }]
            : o.user,
        },
      ],
    }),
  });
  if (!res.ok || !res.body) {
    const j = await res.json().catch(() => ({}));
    throw new AiError(openRouterError(res.status, j?.error?.message));
  }
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  let text = "";
  let finish: string | null = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let nl: number;
    while ((nl = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (data === "[DONE]") continue;
      const evt = JSON.parse(data);
      if (evt.error) throw new AiError(openRouterError(evt.error.code, evt.error.message));
      const choice = evt.choices?.[0];
      const delta: string | undefined = choice?.delta?.content;
      if (delta) {
        text += delta;
        o.onProgress?.(text.length);
      }
      if (choice?.finish_reason) finish = choice.finish_reason;
    }
  }
  if (finish === "length") throw new AiError("The answer was cut off before it finished. Try again.");
  if (finish === "content_filter") throw new AiError("The model declined this request. Try rewording it.");
  if (!text) throw new AiError("The model returned nothing. Try again.");
  return text;
}

function openRouterError(status: number | string | undefined, message?: string): string {
  switch (Number(status)) {
    case 401:
      return "The OpenRouter API key was rejected. Check OPENROUTER_API_KEY.";
    case 402:
      return "The OpenRouter account is out of credit.";
    case 429:
      return "Too many requests right now. Wait a minute and try again.";
    default:
      return `The AI service had a problem${message ? `: ${message}` : ""}. Try again.`;
  }
}

// ---------------------------------------------------------------- Anthropic (direct)

let anthropic: Anthropic | null = null;

async function viaAnthropic<S extends z.ZodObject>(o: AskOptions<S>): Promise<string> {
  anthropic ??= new Anthropic();
  try {
    const stream = anthropic.beta.messages.stream(
      {
        model: MODEL.anthropic,
        max_tokens: 64000,
        // If a safety classifier declines, the API retries on a suitable model in the same call.
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: o.effort ?? "high", format: zodOutputFormat(o.schema) },
        system: [{ type: "text", text: o.system, cache_control: { type: "ephemeral" } }],
        messages: [
          {
            role: "user",
            content: o.images?.length
              ? [...o.images.map((i) => ({ type: "image" as const, source: { type: "base64" as const, media_type: i.mediaType, data: i.data } })), { type: "text" as const, text: o.user }]
              : o.user,
          },
        ],
      },
      { signal: o.signal },
    );
    let chars = 0;
    stream.on("text", (delta) => {
      chars += delta.length;
      o.onProgress?.(chars);
    });
    const message = await stream.finalMessage();
    if (message.stop_reason === "refusal") throw new AiError("The model declined this request. Try rewording it.");
    if (message.stop_reason === "max_tokens") throw new AiError("The answer was cut off before it finished. Try again.");
    return message.content.flatMap((b) => (b.type === "text" ? [b.text] : [])).join("");
  } catch (err) {
    if (err instanceof AiError) throw err;
    if (err instanceof Anthropic.AuthenticationError) throw new AiError("The Anthropic API key was rejected. Check ANTHROPIC_API_KEY.");
    if (err instanceof Anthropic.RateLimitError) throw new AiError("Too many requests right now. Wait a minute and try again.");
    if (err instanceof Anthropic.BadRequestError)
      throw new AiError(err.message.includes("credit balance") ? "The Anthropic account is out of credit. Top it up in the Anthropic Console (Plans & Billing)." : `Request rejected: ${err.message}`);
    if (err instanceof Anthropic.APIError) throw new AiError(`The AI service had a problem (${err.status ?? "network"}). Try again.`);
    throw err;
  }
}
