import { z } from 'zod';
import { assertBudget, recordUsage } from './llm-budget';

/**
 * Structured-output calls to the configured language model (server only).
 * GEMINI_API_KEY selects Google Gemini (default model gemini-3.5-flash-lite); OPENAI_API_KEY selects OpenAI.
 * LLM_PROVIDER=gemini|openai forces one when both keys are present.
 */
export type LlmProvider = 'gemini' | 'openai';

export function llmProvider(): LlmProvider | null {
  const forced = process.env.LLM_PROVIDER;
  if (forced === 'openai') return process.env.OPENAI_API_KEY ? 'openai' : null;
  if (forced === 'gemini') return process.env.GEMINI_API_KEY ? 'gemini' : null;
  if (process.env.GEMINI_API_KEY) return 'gemini';
  if (process.env.OPENAI_API_KEY) return 'openai';
  return null;
}

export function coachModel(provider = llmProvider()) {
  return process.env.COACH_MODEL || (provider === 'openai' ? 'gpt-6-luna' : 'gemini-3.5-flash-lite');
}

export class LlmError extends Error {
  constructor(message: string, readonly retryable = false) {
    super(message);
    this.name = 'LlmError';
  }
}

type Options<T extends z.ZodType> = {
  schema: T;
  name: string;
  system: string;
  user: string;
  maxOutputTokens?: number;
  /** Audio sent with the text (Gemini only; used by the mock interview's fast follow-up). */
  audio?: { mimeType: string; data: Buffer };
  /** Request timeout in milliseconds (default 90 s). */
  timeoutMs?: number;
  /** Retries on 429/5xx (default 2). */
  retries?: number;
};

/** JSON schema for Gemini's responseJsonSchema (zod's draft output minus keys Gemini rejects). */
export function geminiSchema(schema: z.ZodType) {
  const strip = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(strip);
    if (!node || typeof node !== 'object') return node;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(node)) {
      if (k === '$schema' || k === 'additionalProperties' || k === '$id') continue;
      out[k] = strip(v);
    }
    return out;
  };
  return strip(z.toJSONSchema(schema, { target: 'draft-7', io: 'output' }));
}

async function gemini<T extends z.ZodType>(o: Options<T>): Promise<z.infer<T>> {
  const model = coachModel('gemini');
  const body = {
    systemInstruction: { parts: [{ text: o.system }] },
    contents: [
      {
        role: 'user',
        parts: [
          ...(o.audio ? [{ inlineData: { mimeType: o.audio.mimeType, data: o.audio.data.toString('base64') } }] : []),
          { text: o.user },
        ],
      },
    ],
    generationConfig: {
      temperature: 0,
      maxOutputTokens: o.maxOutputTokens ?? 4000,
      responseMimeType: 'application/json',
      responseJsonSchema: geminiSchema(o.schema),
    },
  };
  let delay = 2000;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-goog-api-key': process.env.GEMINI_API_KEY! },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(o.timeoutMs ?? 90000),
    });
    if (res.ok) {
      const data = (await res.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
      };
      const u = data.usageMetadata;
      await recordUsage(u?.promptTokenCount ?? 0, (u?.candidatesTokenCount ?? 0) + (u?.thoughtsTokenCount ?? 0));
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? '').join('') ?? '';
      if (!text) throw new LlmError('The language model returned no content (' + (data.candidates?.[0]?.finishReason ?? 'unknown') + ').');
      return o.schema.parse(JSON.parse(text));
    }
    const retryable = res.status === 429 || res.status >= 500;
    if (retryable && attempt < (o.retries ?? 2)) {
      await new Promise((r) => setTimeout(r, delay));
      delay *= 3;
      continue;
    }
    throw new LlmError(`Language model request failed (${res.status}).`, retryable);
  }
}

async function openai<T extends z.ZodType>(o: Options<T>): Promise<z.infer<T>> {
  const { default: OpenAI } = await import('openai');
  const { zodTextFormat } = await import('openai/helpers/zod');
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 90000, maxRetries: 1 });
  const model = coachModel('openai');
  const response = await client.responses.parse({
    model,
    ...(model.startsWith('gpt-6') ? { reasoning: { effort: 'low' as const } } : {}),
    store: false,
    max_output_tokens: o.maxOutputTokens ?? 4000,
    text: { format: zodTextFormat(o.schema as never, o.name) },
    input: [
      { role: 'system', content: o.system },
      { role: 'user', content: o.user },
    ],
  });
  await recordUsage(response.usage?.input_tokens ?? 0, response.usage?.output_tokens ?? 0);
  if (response.status !== 'completed' || !response.output_parsed) throw new LlmError('The language model response was incomplete.');
  return o.schema.parse(response.output_parsed);
}

export async function generateStructured<T extends z.ZodType>(o: Options<T>): Promise<z.infer<T>> {
  const provider = llmProvider();
  if (!provider) throw new LlmError('No language model is configured.');
  if (o.audio && provider !== 'gemini') throw new LlmError('Audio input needs Gemini.');
  await assertBudget();
  return provider === 'gemini' ? gemini(o) : openai(o);
}
