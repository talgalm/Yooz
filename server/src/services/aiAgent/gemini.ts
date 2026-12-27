import { GEMINI_API_KEY } from '../../config';

export const AGENT_MODEL = process.env.GEMINI_AGENT_MODEL || 'gemini-3.8-flash';
export const LEARNING_MODEL = process.env.GEMINI_LEARNING_MODEL || 'gemini-3.1-flash-lite';
export const TRANSLATION_MODEL = process.env.GEMINI_TRANSLATION_MODEL || 'gemini-3.1-flash-lite';
export const RESEARCH_MODEL = process.env.GEMINI_RESEARCH_MODEL || 'gemini-3.1-flash-lite';
export const CHAT_MODEL = process.env.GEMINI_CHAT_MODEL || 'gemini-3.1-flash-lite';
export const SEARCH_MODEL = process.env.GEMINI_SEARCH_MODEL || 'gemini-3.5-flash-lite';
export const DECISION_MODEL = process.env.GEMINI_DECISION_MODEL || 'gemini-decision-2';
export const EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-2';
export const EMBEDDING_DIMENSIONS = 768;
export const IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-nano-banana-3';
export const IMAGE_PRICE_USD = 0.055;
const IMAGE_TIMEOUT_MS = 120_000;
export const USD_TO_ILS = 3.12;

const API_ROOT = 'https://generativelanguage.googleapis.com/v1beta';
const API_BASE = `${API_ROOT}/models`;
const DEFAULT_TIMEOUT_MS = 90_000;
const RETRYABLE_STATUSES = [429, 500, 502, 503, 504];
const MAX_ATTEMPTS = 3;
const EMBED_BATCH = 100;

export type ThinkingLevel = 'low' | 'medium' | 'high';

export const LOW_THINKING = { model: AGENT_MODEL, thinkingLevel: 'low' } as const;
export const EDITOR_CALL = { ...LOW_THINKING, timeoutMs: 90_000, attempts: 2 } as const;

interface ModelPrice {
  inputPerMillion: number;
  outputPerMillion: number;
}

const MODEL_PRICES: Record<string, ModelPrice> = {
  'gemini-3.8-flash': { inputPerMillion: 0.75, outputPerMillion: 3.75 },
  'gemini-3.5-flash-lite': { inputPerMillion: 0.3, outputPerMillion: 2.5 },
  'gemini-3.1-flash-lite': { inputPerMillion: 0.25, outputPerMillion: 1.5 },
  'gemini-3-flash-preview': { inputPerMillion: 0.5, outputPerMillion: 3 },
  'gemini-2.5-flash-lite': { inputPerMillion: 0.1, outputPerMillion: 0.4 },
  'gemini-decision-2': { inputPerMillion: 0.1, outputPerMillion: 0 },
  'gemini-embedding-2': { inputPerMillion: 0.2, outputPerMillion: 0 },
  'gemini-embedding-001': { inputPerMillion: 0.15, outputPerMillion: 0 },
};
const PRICE_CHANGES: { model: string; from: Date; price: ModelPrice }[] = [
  { model: 'gemini-3.8-flash', from: new Date('2027-01-01T00:00:00Z'), price: { inputPerMillion: 1.5, outputPerMillion: 7.5 } },
];
const FALLBACK_MODEL = 'gemini-3.8-flash';
export const WEB_SEARCH_PRICE_USD = 0.014;

export interface FunctionCall {
  name: string;
  args: Record<string, unknown>;
}

export interface GeminiPart {
  text?: string;
  fileData?: { mimeType: string; fileUri: string };
  functionCall?: FunctionCall;
  functionResponse?: { name: string; response: Record<string, unknown> };
  thoughtSignature?: string;
  thought?: boolean;
}

export interface GeminiContent {
  role: 'user' | 'model';
  parts: GeminiPart[];
}

export interface FunctionDeclaration {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
}

export interface WebSource {
  title: string;
  url: string;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
}

export interface GenerateOptions {
  model?: string;
  system?: string;
  contents: GeminiContent[];
  tools?: FunctionDeclaration[];
  requiredFunction?: string;
  googleSearch?: boolean;
  jsonSchema?: Record<string, unknown>;
  temperature?: number;
  thinkingLevel?: ThinkingLevel;
  maxOutputTokens?: number;
  timeoutMs?: number;
  attempts?: number;
}

export interface GenerateResult {
  text: string;
  functionCalls: FunctionCall[];
  content: GeminiContent;
  usage: Usage;
  costUsd: number;
  sources: WebSource[];
  finishReason: string;
}

interface RawResponse {
  candidates?: {
    content?: { role?: string; parts?: GeminiPart[] };
    finishReason?: string;
    groundingMetadata?: { groundingChunks?: { web?: { uri?: string; title?: string } }[] };
  }[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number };
}

export class GeminiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export class IncompleteAnswer extends GeminiError {
  constructor(readonly finishReason: string, readonly costUsd: number) {
    super(`Gemini stopped before a complete answer: ${finishReason}`, 0);
  }
}

const COMPLETE_FINISH = 'STOP';
const RETRYABLE_FINISHES = new Set(['OTHER', 'MALFORMED_FUNCTION_CALL', 'UNEXPECTED_TOOL_CALL', 'TOO_MANY_TOOL_CALLS', 'RECITATION', 'FINISH_REASON_UNSPECIFIED', 'UNKNOWN']);
const FINISH_ATTEMPTS = 2;

export type FinishOutcome = 'complete' | 'retry' | 'fail';

export function finishOutcome(finishReason: string): FinishOutcome {
  if (finishReason === COMPLETE_FINISH) return 'complete';
  return RETRYABLE_FINISHES.has(finishReason) ? 'retry' : 'fail';
}

export function priceFor(model: string, at = new Date()): ModelPrice {
  const priced = MODEL_PRICES[model] ? model : FALLBACK_MODEL;
  const change = PRICE_CHANGES.filter((each) => each.model === priced && each.from <= at).at(-1);
  return change?.price ?? MODEL_PRICES[priced];
}

export function costOf(model: string, usage: Usage, at = new Date()): number {
  const price = priceFor(model, at);
  return (usage.inputTokens * price.inputPerMillion + usage.outputTokens * price.outputPerMillion) / 1_000_000;
}

export function parseGenerateResponse(data: RawResponse, model: string, searched: boolean): GenerateResult {
  const candidate = data.candidates?.[0];
  const parts = candidate?.content?.parts ?? [];
  const usage: Usage = {
    inputTokens: data.usageMetadata?.promptTokenCount ?? 0,
    outputTokens: (data.usageMetadata?.candidatesTokenCount ?? 0) + (data.usageMetadata?.thoughtsTokenCount ?? 0),
  };
  const sources: WebSource[] = [];
  for (const chunk of candidate?.groundingMetadata?.groundingChunks ?? []) {
    if (chunk.web?.uri && !sources.some((s) => s.url === chunk.web?.uri)) {
      sources.push({ title: chunk.web.title || chunk.web.uri, url: chunk.web.uri });
    }
  }
  return {
    text: parts.filter((p) => p.text && !p.thought).map((p) => p.text).join(''),
    functionCalls: parts.filter((p) => p.functionCall).map((p) => p.functionCall as FunctionCall),
    content: { role: 'model', parts },
    usage,
    costUsd: costOf(model, usage) + (searched ? WEB_SEARCH_PRICE_USD : 0),
    sources,
    finishReason: candidate?.finishReason ?? data.promptFeedback?.blockReason ?? 'UNKNOWN',
  };
}

export function requestBody(options: GenerateOptions): Record<string, unknown> {
  const tools: Record<string, unknown>[] = [];
  if (options.tools?.length) tools.push({ functionDeclarations: options.tools });
  if (options.googleSearch) tools.push({ google_search: {} });
  const generationConfig: Record<string, unknown> = { temperature: options.temperature ?? 0.4 };
  if (options.maxOutputTokens) generationConfig.maxOutputTokens = options.maxOutputTokens;
  if (options.thinkingLevel) generationConfig.thinkingConfig = { thinkingLevel: options.thinkingLevel };
  if (options.jsonSchema) {
    generationConfig.responseMimeType = 'application/json';
    generationConfig.responseJsonSchema = options.jsonSchema;
  }
  return {
    contents: options.contents,
    ...(options.system && { systemInstruction: { parts: [{ text: options.system }] } }),
    ...(tools.length > 0 && { tools }),
    ...(options.requiredFunction && { toolConfig: { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: [options.requiredFunction] } } }),
    generationConfig,
  };
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function postJson<T>(url: string, body: unknown, timeoutMs: number, attempts = MAX_ATTEMPTS): Promise<T> {
  if (!GEMINI_API_KEY) throw new GeminiError('GEMINI_API_KEY is not configured', 0);
  let lastError: GeminiError | null = null;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': GEMINI_API_KEY },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(timeoutMs),
      });
      if (res.ok) return (await res.json()) as T;
      const detail = (await res.text()).slice(0, 300);
      lastError = new GeminiError(`Gemini ${res.status}: ${detail}`, res.status);
      if (!RETRYABLE_STATUSES.includes(res.status)) throw lastError;
    } catch (err) {
      if (err instanceof GeminiError && !RETRYABLE_STATUSES.includes(err.status)) throw err;
      lastError = err instanceof GeminiError ? err : new GeminiError(err instanceof Error ? err.message : String(err), 0);
    }
    if (attempt < attempts) await wait(1500 * attempt);
  }
  throw lastError ?? new GeminiError('Gemini request failed', 0);
}

export async function generate(options: GenerateOptions): Promise<GenerateResult> {
  const model = options.model || AGENT_MODEL;
  let lostUsd = 0;
  let finishReason = 'UNKNOWN';
  for (let attempt = 1; attempt <= FINISH_ATTEMPTS; attempt += 1) {
    const data = await postJson<RawResponse>(
      `${API_BASE}/${model}:generateContent`,
      requestBody(options),
      options.timeoutMs ?? DEFAULT_TIMEOUT_MS,
      options.attempts,
    );
    const result = parseGenerateResponse(data, model, Boolean(options.googleSearch));
    const outcome = finishOutcome(result.finishReason);
    if (outcome === 'complete') return { ...result, costUsd: result.costUsd + lostUsd };
    lostUsd += result.costUsd;
    finishReason = result.finishReason;
    if (outcome === 'fail') break;
  }
  throw new IncompleteAnswer(finishReason, lostUsd);
}

export interface GeneratedImage {
  bytes: Buffer;
  mimeType: string;
  costUsd: number;
}

interface ImagePart {
  text?: string;
  inlineData?: { mimeType?: string; data?: string };
}

export function imageRequestBody(prompt: string, aspectRatio = '4:3'): Record<string, unknown> {
  return {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio } },
  };
}

export function imageFromResponse(data: { candidates?: { content?: { parts?: ImagePart[] } }[] }): { bytes: Buffer; mimeType: string } | null {
  const part = (data.candidates?.[0]?.content?.parts ?? []).find((p) => p.inlineData?.data);
  if (!part?.inlineData?.data) return null;
  return { bytes: Buffer.from(part.inlineData.data, 'base64'), mimeType: part.inlineData.mimeType || 'image/png' };
}

export async function generateImage(prompt: string, options: { aspectRatio?: string; attempts?: number } = {}): Promise<GeneratedImage> {
  const data = await postJson<{ candidates?: { content?: { parts?: ImagePart[] } }[] }>(`${API_BASE}/${IMAGE_MODEL}:generateContent`, imageRequestBody(prompt, options.aspectRatio), IMAGE_TIMEOUT_MS, options.attempts);
  const image = imageFromResponse(data);
  if (!image) throw new GeminiError('Gemini returned no image', 0);
  return { ...image, costUsd: IMAGE_PRICE_USD };
}

export function parseJson<T>(text: string): T | null {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '');
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    return null;
  }
}

export interface Decision {
  confidence: number;
  costUsd: number;
}

export async function decide(input: string, question: string, timeoutMs: number, attempts = 1): Promise<Decision> {
  const data = await postJson<{ answers?: { decision?: { noul?: number } }; usage?: { total_input_tokens?: number } }>(
    `${API_ROOT}/decisions`,
    { model: DECISION_MODEL, input, questions: { decision: { type: 'noul', instructions: question } } },
    timeoutMs,
    attempts,
  );
  const confidence = data.answers?.decision?.noul;
  if (typeof confidence !== 'number') throw new GeminiError('Gemini returned no decision', 0);
  return { confidence, costUsd: costOf(DECISION_MODEL, { inputTokens: data.usage?.total_input_tokens ?? 0, outputTokens: 0 }) };
}

export type EmbeddingTask = 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY';

export function embeddingInput(text: string, task: EmbeddingTask): string {
  return task === 'RETRIEVAL_QUERY' ? `task: search result | query: ${text}` : text;
}

export async function embed(texts: string[], task: EmbeddingTask): Promise<{ vectors: number[][]; costUsd: number }> {
  const vectors: number[][] = [];
  let tokens = 0;
  for (let i = 0; i < texts.length; i += EMBED_BATCH) {
    const batch = texts.slice(i, i + EMBED_BATCH);
    const data = await postJson<{ embeddings?: { values?: number[] }[] }>(
      `${API_BASE}/${EMBEDDING_MODEL}:batchEmbedContents`,
      {
        requests: batch.map((text) => ({
          model: `models/${EMBEDDING_MODEL}`,
          content: { parts: [{ text: embeddingInput(text, task) }] },
          outputDimensionality: EMBEDDING_DIMENSIONS,
        })),
      },
      DEFAULT_TIMEOUT_MS,
    );
    const returned = data.embeddings ?? [];
    if (returned.length !== batch.length) throw new GeminiError('Embedding count mismatch', 0);
    for (const item of returned) vectors.push(item.values ?? []);
    tokens += batch.reduce((sum, text) => sum + Math.ceil(text.length / 3), 0);
  }
  return { vectors, costUsd: costOf(EMBEDDING_MODEL, { inputTokens: tokens, outputTokens: 0 }) };
}
