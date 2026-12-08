import { GoogleGenAI, ThinkingLevel, type GenerateContentResponseUsageMetadata } from '@google/genai';

import { logAiCost } from './shared/server/ai-cost-log.ts';

export type Thinking = 'low' | 'medium' | 'high';
const LEVEL: Record<Thinking, ThinkingLevel> = { low: ThinkingLevel.LOW, medium: ThinkingLevel.MEDIUM, high: ThinkingLevel.HIGH };

let client: GoogleGenAI | null = null;
let clientKey = '';

/** Plain text from one prompt. Throws on an empty answer so callers never save blanks. */
export async function generateText(
  apiKey: string,
  model: string,
  prompt: string,
  opts: { temperature?: number; timeoutMs?: number; jsonSchema?: unknown; thinking?: Thinking } = {},
): Promise<string> {
  if (!client || clientKey !== apiKey) {
    client = new GoogleGenAI({ apiKey });
    clientKey = apiKey;
  }
  const res = await client.models.generateContent({
    model,
    contents: prompt,
    config: {
      temperature: opts.temperature ?? 0.6,
      ...(opts.jsonSchema ? { responseMimeType: 'application/json', responseJsonSchema: opts.jsonSchema } : {}),
      ...(opts.thinking ? { thinkingConfig: { thinkingLevel: LEVEL[opts.thinking] } } : {}),
      httpOptions: { timeout: opts.timeoutMs ?? 30_000 },
    },
  });
  await logAiCost(model, res.usageMetadata);
  const text = (res.text ?? '').trim();
  if (!text) throw new Error('Empty answer from model');
  return text;
}

/**
 * Plain text streamed from one prompt. `onText` gets the whole text so far after each chunk.
 * The timeout covers the whole stream, not only the first byte.
 */
export async function streamText(
  apiKey: string,
  model: string,
  prompt: string,
  onText: (soFar: string) => void,
  opts: { temperature?: number; timeoutMs?: number; thinking?: Thinking } = {},
): Promise<string> {
  if (!client || clientKey !== apiKey) {
    client = new GoogleGenAI({ apiKey });
    clientKey = apiKey;
  }
  const timeoutMs = opts.timeoutMs ?? 30_000;
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(new Error('Model call timed out')), timeoutMs);
  let text = '';
  let usage: GenerateContentResponseUsageMetadata | undefined;
  try {
    const stream = await client.models.generateContentStream({
      model,
      contents: prompt,
      config: {
        temperature: opts.temperature ?? 0.6,
        ...(opts.thinking ? { thinkingConfig: { thinkingLevel: LEVEL[opts.thinking] } } : {}),
        httpOptions: { timeout: timeoutMs },
        abortSignal: abort.signal,
      },
    });
    for await (const chunk of stream) {
      // Usage is on the last chunk; keep the newest one seen.
      if (chunk.usageMetadata) usage = chunk.usageMetadata;
      const part = chunk.text;
      if (part) {
        text += part;
        onText(text);
      }
    }
    // Never return a cut answer as a whole one.
    if (abort.signal.aborted) throw abort.signal.reason instanceof Error ? abort.signal.reason : new Error('Model call timed out');
  } finally {
    clearTimeout(timer);
    // A failed or cut stream still cost tokens; log what was used.
    if (usage) await logAiCost(model, usage);
  }
  text = text.trim();
  if (!text) throw new Error('Empty answer from model');
  return text;
}
