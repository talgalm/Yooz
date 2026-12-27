import { OPENAI_API_KEY } from '../../config';
import type { GenerateOptions, GenerateResult } from './gemini';

export const LUNA_MODEL = 'gpt-6-luna';
export const OPENAI_URL = 'https://api.openai.com/v1/responses';
export const OPENAI = { name: 'OpenAI', key: OPENAI_API_KEY, headers: { Authorization: `Bearer ${OPENAI_API_KEY}` } };

const PRICE_PER_MILLION = { input: 0.1, cachedInput: 0.01, cacheWrite: 0.125, output: 0.5 };
const MAX_OUTPUT_TOKENS = 24_000;

type Schema = Record<string, unknown>;

interface OutputItem {
  type: string;
  content?: { type: string; text?: string }[];
}

export interface OpenAiResponse {
  status?: string;
  incomplete_details?: { reason?: string } | null;
  output?: OutputItem[];
  usage?: {
    input_tokens?: number;
    output_tokens?: number;
    input_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number };
  };
}

export const isOpenAiModel = (model: string): boolean => model.startsWith('gpt-');

const isObject = (value: unknown): value is Schema => Boolean(value) && typeof value === 'object' && !Array.isArray(value);

export function strictSchema(schema: Schema): Schema {
  const strict: Schema = { ...schema };
  if (isObject(schema.properties)) {
    const required = new Set(Array.isArray(schema.required) ? schema.required : []);
    const optional = (value: Schema): Schema => ({ anyOf: [value, { type: 'null' }] });
    const entries = Object.entries(schema.properties).map(([name, value]) => {
      const inner = strictSchema(value as Schema);
      return [name, required.has(name) ? inner : optional(inner)] as const;
    });
    strict.properties = Object.fromEntries(entries);
    strict.required = entries.map(([name]) => name);
    strict.additionalProperties = false;
  }
  if (isObject(schema.items)) {
    strict.items = strictSchema(schema.items);
    if (schema.items.type === 'string') {
      delete strict.minItems;
      delete strict.maxItems;
    }
  }
  if (Array.isArray(schema.anyOf)) strict.anyOf = schema.anyOf.map((option) => strictSchema(option as Schema));
  return strict;
}

export function withoutNulls(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(withoutNulls);
  if (!isObject(value)) return value;
  return Object.fromEntries(Object.entries(value).filter(([, inner]) => inner !== null).map(([key, inner]) => [key, withoutNulls(inner)]));
}

export function openAiRequest(model: string, options: GenerateOptions): Record<string, unknown> {
  return {
    model,
    store: false,
    max_output_tokens: MAX_OUTPUT_TOKENS,
    ...(options.thinkingLevel && { reasoning: { effort: options.thinkingLevel } }),
    ...(options.system && { instructions: options.system }),
    input: options.contents.map(({ role, parts }) => ({ role: role === 'model' ? 'assistant' : 'user', content: parts.map((part) => part.text ?? '').join('\n') })),
    ...(options.jsonSchema && { text: { format: { type: 'json_schema', name: 'answer', strict: true, schema: strictSchema(options.jsonSchema) } } }),
  };
}

function finishReasonOf(data: OpenAiResponse, refused: boolean): string {
  if (refused || data.incomplete_details?.reason === 'content_filter') return 'SAFETY';
  if (data.status === 'completed') return 'STOP';
  return data.incomplete_details?.reason === 'max_output_tokens' ? 'MAX_TOKENS' : 'OTHER';
}

function withoutNullFields(text: string): string {
  try {
    return JSON.stringify(withoutNulls(JSON.parse(text)));
  } catch {
    return text;
  }
}

function costOfUsage(usage: OpenAiResponse['usage']): number {
  const cached = usage?.input_tokens_details?.cached_tokens ?? 0;
  const written = usage?.input_tokens_details?.cache_write_tokens ?? 0;
  const fresh = Math.max(0, (usage?.input_tokens ?? 0) - cached - written);
  const { input, cachedInput, cacheWrite, output } = PRICE_PER_MILLION;
  return (fresh * input + cached * cachedInput + written * cacheWrite + (usage?.output_tokens ?? 0) * output) / 1_000_000;
}

export function parseOpenAiResponse(data: OpenAiResponse, asked: { json: boolean }): GenerateResult {
  const contents = (data.output ?? []).filter((item) => item.type === 'message').flatMap((item) => item.content ?? []);
  const answer = contents.filter((content) => content.type === 'output_text').map((content) => content.text ?? '').join('');
  const text = asked.json ? withoutNullFields(answer) : answer;
  return {
    text,
    functionCalls: [],
    content: { role: 'model', parts: [{ text }] },
    usage: { inputTokens: data.usage?.input_tokens ?? 0, outputTokens: data.usage?.output_tokens ?? 0 },
    costUsd: costOfUsage(data.usage),
    sources: [],
    finishReason: finishReasonOf(data, contents.some((content) => content.type === 'refusal')),
  };
}
