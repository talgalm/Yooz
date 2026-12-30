import crypto from 'node:crypto';
import { GEMINI_API_KEY } from '../config';
import { ContentTranslation } from '../models/ContentTranslation';
import { DEFAULT_LANG, languageOf } from '../utils/languages';
import { plainDashes } from '../utils/plainDashes';
import { generate, parseJson, TRANSLATION_CALL } from './aiAgent/gemini';

const HEBREW = /[֐-׿]/;

const SKIP_KEYS = new Set([
  '_id', 'id', 'ref', 'code', 'type', 'key', 'slug', 'lang', 'token', 'password',
  'url', 'image', 'imageUrl', 'images', 'video', 'videoUrl', 'audio', 'audioUrl',
  'icon', 'iconUrl', 'logo', 'logoUrl', 'backgroundImage', 'spiderSvg', 'svg',
  'color', 'bg', 'background', 'theme', 'font', 'className',
  'email', 'phone', 'phoneNumber', 'managerEmail', 'splitGroupId', 'topic',
]);

function isProse(value: string): boolean {
  if (!HEBREW.test(value)) return false;
  if (value.length > 2000) return false;
  if (/^(https?:\/\/|\/|data:)/.test(value)) return false;
  return true;
}

export function collectProse(payload: unknown, out = new Set<string>()): Set<string> {
  if (typeof payload === 'string') {
    if (isProse(payload)) out.add(payload);
    return out;
  }
  if (Array.isArray(payload)) {
    for (const item of payload) collectProse(item, out);
    return out;
  }
  if (payload && typeof payload === 'object') {
    for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
      if (SKIP_KEYS.has(key)) continue;
      collectProse(value, out);
    }
  }
  return out;
}

function recordingSaysAnotherText(source: Record<string, unknown>, translated: Record<string, unknown>): boolean {
  return !!source.audioUrl && source.answer !== translated.answer;
}

export function applyTranslations<T>(payload: T, map: Map<string, string>): T {
  if (typeof payload === 'string') return (map.get(payload) ?? payload) as T;
  if (Array.isArray(payload)) return payload.map((item) => applyTranslations(item, map)) as T;
  if (payload && typeof payload === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
      out[key] = SKIP_KEYS.has(key) ? value : applyTranslations(value, map);
    }
    if (recordingSaysAnotherText(payload as Record<string, unknown>, out)) delete out.audioUrl;
    return out as T;
  }
  return payload;
}

export function cacheKey(lang: string, source: string): string {
  return crypto.createHash('sha256').update(`${lang}:${source}`).digest('hex');
}

export const BATCH_SIZE = 40;
const BATCH_TIMEOUT_MS = 30_000;

export function translatedText(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? plainDashes(value) : null;
}

function buildPrompt(lang: string, sources: string[]): string {
  return [
    `Translate each item of this JSON array from ${languageOf(DEFAULT_LANG).name} into ${languageOf(lang).name}.`,
    'These are strings from a game: station names, riddles, questions, hints and button labels.',
    'Rules:',
    '- Reply with a JSON array of the same length and order, nothing else.',
    '- Keep the tone and the register of the original, including how formal it is.',
    '- Keep names of places, people and brands as they are.',
    '- Keep any numbers, punctuation and emoji exactly as they appear.',
    '- A riddle stays a riddle: translate it so it still works as one, do not solve it.',
    '',
    JSON.stringify(sources),
  ].join('\n');
}

export type BatchAnswer = string[] | 'mismatch' | null;

async function askTranslator(lang: string, sources: string[]): Promise<BatchAnswer> {
  try {
    const { text } = await generate({
      ...TRANSLATION_CALL,
      contents: [{ role: 'user', parts: [{ text: buildPrompt(lang, sources) }] }],
      jsonOutput: true,
      temperature: 0.2,
      timeoutMs: BATCH_TIMEOUT_MS,
      attempts: 1,
    });
    const parsed = parseJson<unknown>(text);
    if (!Array.isArray(parsed)) return null;
    if (parsed.length !== sources.length) return 'mismatch';
    return parsed.map((v, i) => translatedText(v) ?? sources[i]);
  } catch {
    return null;
  }
}

export async function translateInHalves(batch: string[], ask: (sources: string[]) => Promise<BatchAnswer>): Promise<(string | null)[]> {
  const answer = await ask(batch);
  if (Array.isArray(answer)) return answer;
  if (answer === null || batch.length === 1) return batch.map(() => null);
  const half = Math.ceil(batch.length / 2);
  const [first, second] = await Promise.all([translateInHalves(batch.slice(0, half), ask), translateInHalves(batch.slice(half), ask)]);
  return [...first, ...second];
}

export async function cachedTranslations(
  sources: string[],
  lang: string
): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  if (sources.length === 0 || lang === DEFAULT_LANG) return map;

  const keys = sources.map((s) => cacheKey(lang, s));
  const cached = await ContentTranslation.find({ key: { $in: keys } }).lean();
  for (const row of cached) map.set(row.source, row.translated);
  return map;
}

export async function translationsFor(sources: string[], lang: string): Promise<Map<string, string>> {
  const map = await cachedTranslations(sources, lang);
  if (sources.length === 0 || lang === DEFAULT_LANG) return map;

  const missing = sources.filter((s) => !map.has(s));
  if (missing.length === 0 || !GEMINI_API_KEY) return map;

  for (let i = 0; i < missing.length; i += BATCH_SIZE) {
    const batch = missing.slice(i, i + BATCH_SIZE);
    const translated = await translateInHalves(batch, (sources) => askTranslator(lang, sources));
    const rows = batch.flatMap((source, j) => {
      const text = translated[j];
      return text ? [{ key: cacheKey(lang, source), lang, source, translated: text }] : [];
    });
    if (rows.length === 0) continue;
    for (const row of rows) map.set(row.source, row.translated);
    await ContentTranslation.insertMany(rows, { ordered: false }).catch(() => undefined);
  }

  return map;
}

export async function translateText(text: string, lang: string): Promise<string> {
  if (!text || !lang || lang === DEFAULT_LANG) return text;
  if (!HEBREW.test(text)) return text;
  try {
    const map = await translationsFor([text], lang);
    return map.get(text) ?? text;
  } catch {
    return text;
  }
}

export async function translateContent<T>(payload: T, lang: string): Promise<T> {
  if (!lang || lang === DEFAULT_LANG) return payload;
  const sources = [...collectProse(payload)];
  if (sources.length === 0) return payload;

  const map = await translationsFor(sources, lang);
  return map.size === 0 ? payload : applyTranslations(payload, map);
}
