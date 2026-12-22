import { languageOf } from '../../utils/languages';
import { generate, LEARNING_MODEL, parseJson } from '../aiAgent/gemini';
import type { CostMeter } from './content';
import type { Lesson, LearningLanguage, RetestStation } from './types';

const UNTOUCHED_KEYS = new Set(['topic', 'sourceIds', 'sources', 'media', 'kind', 'id', 'documentId', 'url', 'proof']);
const MAX_CHANGE = 0.15;
const MEANING_WORDS = ['לא', 'אין', 'אסור', 'מותר', 'חובה', 'ללא', 'בלי', 'רק', 'not', 'no', 'never', 'must', 'only', 'allowed'];

function textsIn(value: unknown, out: string[]): string[] {
  if (typeof value === 'string') {
    if (value.trim()) out.push(value);
  } else if (Array.isArray(value)) {
    value.forEach((item) => textsIn(item, out));
  } else if (value && typeof value === 'object') {
    for (const [key, inner] of Object.entries(value)) if (!UNTOUCHED_KEYS.has(key)) textsIn(inner, out);
  }
  return out;
}

function withTexts<T>(value: T, next: () => string): T {
  if (typeof value === 'string') return (value.trim() ? next() : value) as T;
  if (Array.isArray(value)) return value.map((item) => withTexts(item, next)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, inner]) => [key, UNTOUCHED_KEYS.has(key) ? inner : withTexts(inner, next)])) as T;
  }
  return value;
}

function editDistance(a: string, b: string): number {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    previous = current;
  }
  return previous[b.length];
}

function countOf(text: string, word: string): number {
  return text.toLowerCase().split(word).length - 1;
}

export function isLightFix(before: string, after: string): boolean {
  if (!after.trim()) return false;
  if ((before.match(/\d+/g) ?? []).join(',') !== (after.match(/\d+/g) ?? []).join(',')) return false;
  if (MEANING_WORDS.some((word) => countOf(before, word) !== countOf(after, word))) return false;
  return editDistance(before, after) <= Math.max(1, Math.ceil(before.length * MAX_CHANGE));
}

async function proofreadTexts(texts: string[], language: LearningLanguage, meter: CostMeter): Promise<string[]> {
  if (texts.length === 0) return texts;
  const response = await generate({
    model: LEARNING_MODEL,
    contents: [{
      role: 'user',
      parts: [{
        text: [
          `Proofread these short texts in ${languageOf(language).name}, written for workers.`,
          'Fix only spelling, typos, grammar and letters from another alphabet. Never change a fact, a number, a name, a negation or the meaning, and do not rewrite a text that is already correct.',
          'Check especially: agreement in gender and number, the verb that goes with each noun, a missing small word or letter that joins two actions, a word in the wrong form (noun instead of verb, active instead of passive), and a full stop between a short scene and the question after it.',
          `Return exactly ${texts.length} texts, in the same order.`,
          '',
          JSON.stringify(texts),
        ].join('\n'),
      }],
    }],
    jsonSchema: { type: 'object', properties: { texts: { type: 'array', items: { type: 'string' } } }, required: ['texts'] },
    temperature: 0,
  }).catch(() => null);
  if (!response) return texts;
  meter.add(response.costUsd);
  const fixed = parseJson<{ texts?: unknown }>(response.text)?.texts;
  if (!Array.isArray(fixed) || fixed.length !== texts.length) return texts;
  return texts.map((text, i) => (typeof fixed[i] === 'string' && isLightFix(text, fixed[i]) ? fixed[i] : text));
}

async function proofreadValue<T>(value: T, language: LearningLanguage, meter: CostMeter): Promise<T> {
  const fixed = await proofreadTexts(textsIn(value, []), language, meter);
  let index = 0;
  return withTexts(value, () => fixed[index++]);
}

export async function proofreadLesson(lesson: Lesson, language: LearningLanguage, meter: CostMeter): Promise<Lesson> {
  const { title, text, keyPoints } = await proofreadValue({ title: lesson.title, text: lesson.text, keyPoints: lesson.keyPoints }, language, meter);
  return { ...lesson, title, text, keyPoints };
}

export async function proofreadStation(station: RetestStation, language: LearningLanguage, meter: CostMeter): Promise<RetestStation> {
  const { title, content } = await proofreadValue({ title: station.title, content: station.content }, language, meter);
  return { ...station, title, content };
}
