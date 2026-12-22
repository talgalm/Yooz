import { GEMINI_API_KEY } from '../../config';

export const AGENT_MODEL = process.env.GEMINI_AGENT_MODEL || 'gemini-3.8-flash';
export const LEARNING_MODEL = process.env.GEMINI_LEARNING_MODEL || 'gemini-3.1-flash-lite';
export const EMBEDDING_MODEL = process.env.GEMINI_EMBEDDING_MODEL || 'gemini-embedding-2';
export const EMBEDDING_DIMENSIONS = 768;
export const IMAGE_MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-3.1-flash-image';
export const IMAGE_PRICE_USD = 0.04;
const IMAGE_TIMEOUT_MS = 120_000;
export const USD_TO_ILS = 3.12;

const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const DEFAULT_TIMEOUT_MS = 90_000;
const RETRYABLE_STATUSES = [429, 500, 502, 503, 504];
const MAX_ATTEMPTS = 3;
const EMBED_BATCH = 100;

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
  'gemini-embedding-2': { inputPerMillion: 0.15, outputPerMillion: 0 },
  'gemini-embedding-001': { inputPerMillion: 0.15, outputPerMillion: 0 },
};
const FALLBACK_PRICE = MODEL_PRICES['gemini-3.8-flash'];
export const WEB_SEARCH_PRICE_USD = 0.035;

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
  maxOutputTokens?: number;
  timeoutMs?: number;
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

export function priceFor(model: string): ModelPrice {
  return MODEL_PRICES[model] ?? FALLBACK_PRICE;
}

export function costOf(model: string, usage: Usage): number {
  const price = priceFor(model);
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

async function postJson<T>(url: string, body: unknown, timeoutMs: number): Promise<T> {
  if (!GEMINI_API_KEY) throw new GeminiError('GEMINI_API_KEY is not configured', 0);
  let lastError: GeminiError | null = null;
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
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
    if (attempt < MAX_ATTEMPTS) await wait(1500 * attempt);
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

export async function generateImage(prompt: string): Promise<GeneratedImage> {
  const data = await postJson<{ candidates?: { content?: { parts?: ImagePart[] } }[] }>(`${API_BASE}/${IMAGE_MODEL}:generateContent`, imageRequestBody(prompt), IMAGE_TIMEOUT_MS);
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

export interface UploadedFile {
  name: string;
  uri: string;
  mimeType: string;
}

interface RawFile {
  name: string;
  uri: string;
  mimeType?: string;
  state?: 'PROCESSING' | 'ACTIVE' | 'FAILED';
}

const FILES_API = 'https://generativelanguage.googleapis.com/v1beta';
const UPLOAD_API = 'https://generativelanguage.googleapis.com/upload/v1beta/files';
const UPLOAD_TIMEOUT_MS = 120_000;
const FILE_READY_POLLS = 30;

export async function uploadFile(bytes: Buffer, mimeType: string, displayName: string): Promise<UploadedFile> {
  if (!GEMINI_API_KEY) throw new GeminiError('GEMINI_API_KEY is not configured', 0);
  const start = await fetch(UPLOAD_API, {
    method: 'POST',
    headers: {
      'x-goog-api-key': GEMINI_API_KEY,
      'X-Goog-Upload-Protocol': 'resumable',
      'X-Goog-Upload-Command': 'start',
      'X-Goog-Upload-Header-Content-Length': String(bytes.length),
      'X-Goog-Upload-Header-Content-Type': mimeType,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ file: { display_name: displayName } }),
    signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS),
  });
  const uploadUrl = start.headers.get('x-goog-upload-url');
  if (!start.ok || !uploadUrl) throw new GeminiError(`Gemini upload ${start.status}: ${(await start.text()).slice(0, 300)}`, start.status);
  const done = await fetch(uploadUrl, {
    method: 'POST',
    headers: { 'X-Goog-Upload-Offset': '0', 'X-Goog-Upload-Command': 'upload, finalize' },
    body: new Uint8Array(bytes),
    signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
  });
  if (!done.ok) throw new GeminiError(`Gemini upload ${done.status}: ${(await done.text()).slice(0, 300)}`, done.status);
  let file = ((await done.json()) as { file: RawFile }).file;
  for (let poll = 0; file.state === 'PROCESSING' && poll < FILE_READY_POLLS; poll += 1) {
    await wait(1000);
    const res = await fetch(`${FILES_API}/${file.name}`, { headers: { 'x-goog-api-key': GEMINI_API_KEY }, signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS) });
    if (res.ok) file = (await res.json()) as RawFile;
  }
  if (file.state !== 'ACTIVE') {
    await deleteFile(file.name);
    throw new GeminiError(`Gemini file ${file.name} is ${file.state ?? 'unknown'}`, 0);
  }
  return { name: file.name, uri: file.uri, mimeType: file.mimeType ?? mimeType };
}

export async function deleteFile(name: string): Promise<void> {
  if (!GEMINI_API_KEY) return;
  await fetch(`${FILES_API}/${name}`, { method: 'DELETE', headers: { 'x-goog-api-key': GEMINI_API_KEY }, signal: AbortSignal.timeout(DEFAULT_TIMEOUT_MS) }).catch(() => undefined);
}

export type EmbeddingTask = 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY';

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
          content: { parts: [{ text }] },
          taskType: task,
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
