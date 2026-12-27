import { ContentTranslation } from '../models/ContentTranslation';
import { DEFAULT_LANG, languageOf } from '../utils/languages';
import { generate, parseJson, REVIEW_CALL } from './aiAgent/gemini';
import { BATCH_SIZE, cachedTranslations, cacheKey, translatedText } from './contentTranslation';

export interface Translation {
  source: string;
  translated: string;
}

export interface TranslationFix extends Translation {
  corrected: string;
}

const FIXES_SCHEMA = {
  type: 'object',
  properties: {
    fixes: {
      type: 'array',
      items: { type: 'object', properties: { n: { type: 'integer' }, problem: { type: 'string' }, text: { type: 'string' } }, required: ['n', 'problem', 'text'] },
    },
  },
  required: ['fixes'],
};

export function translationCheckPrompt(translations: Translation[], lang: string): string {
  const from = languageOf(DEFAULT_LANG).name;
  const to = languageOf(lang).name;
  return [
    `You check a machine translation from ${from} into ${to} of the texts of a game or a workplace test: names, questions, answer options, statements, hints, riddles.`,
    `Fix only a real problem: the meaning changed (a lost or added negation, a different number or rule, an answer that became right or wrong), a wrong or misleading term, a missing detail that matters, text left in ${from}, or a sentence that a reader of ${to} would stumble on. Do not touch a translation that is only worded differently from how you would word it.`,
    `Return each fix as the item number, the problem in a few words, and the full corrected ${to} text. Return an empty list if all is well. Plain hyphens only.`,
    '',
    ...translations.map(({ source, translated }, i) => `${i + 1}. ${DEFAULT_LANG.toUpperCase()}: ${source}\n   ${lang.toUpperCase()}: ${translated}`),
  ].join('\n');
}

export function translationFixes(translations: Translation[], answer: unknown): TranslationFix[] {
  const listed = (answer as { fixes?: unknown } | null)?.fixes;
  const corrected = new Map<Translation, string>();
  for (const fix of Array.isArray(listed) ? (listed as { n?: unknown; text?: unknown }[]) : []) {
    const translation = translations[Number(fix?.n) - 1];
    const text = translatedText(fix?.text);
    if (translation && text) corrected.set(translation, text);
  }
  return [...corrected].flatMap(([translation, text]) => (text === translation.translated ? [] : [{ ...translation, corrected: text }]));
}

async function fixesFor(translations: Translation[], lang: string): Promise<TranslationFix[]> {
  try {
    const response = await generate({
      ...REVIEW_CALL,
      contents: [{ role: 'user', parts: [{ text: translationCheckPrompt(translations, lang) }] }],
      jsonSchema: FIXES_SCHEMA,
      temperature: 0,
    });
    return translationFixes(translations, parseJson<unknown>(response.text));
  } catch (err) {
    console.warn('[translation] the check failed, the translation stays as it was', lang, err);
    return [];
  }
}

export async function checkStoredTranslations(sources: string[], lang: string): Promise<number> {
  const cached = await cachedTranslations(sources, lang);
  const stored = sources.flatMap((source) => {
    const translated = cached.get(source);
    return translated ? [{ source, translated }] : [];
  });
  let fixed = 0;
  for (let i = 0; i < stored.length; i += BATCH_SIZE) {
    const fixes = await fixesFor(stored.slice(i, i + BATCH_SIZE), lang);
    if (fixes.length === 0) continue;
    const written = await ContentTranslation.bulkWrite(
      fixes.map(({ source, translated, corrected }) => ({ updateOne: { filter: { key: cacheKey(lang, source), translated }, update: { $set: { translated: corrected } } } })),
      { ordered: false },
    );
    fixed += written.modifiedCount;
  }
  return fixed;
}
