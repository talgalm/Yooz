import { cachedTranslations, translationsFor } from './contentTranslation';
import { DEFAULT_LANG } from '../utils/languages';

export type NameOf = (name: string) => string;

export const PAGE_WAIT_MS = 1500;
export const SEND_WAIT_MS = 25_000;
export const READ_WAIT_MS = 20_000;

const HEBREW = /[\u0590-\u05FF]/;

const unchanged: NameOf = (name) => name;

function giveUpAfter(ms: number): Promise<null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    timer.unref?.();
  });
}

export async function namesIn(language: string, names: (string | null | undefined)[], waitMs = PAGE_WAIT_MS): Promise<NameOf> {
  const sources = [...new Set(names.filter((name): name is string => Boolean(name) && HEBREW.test(name ?? '')))];
  if (language === DEFAULT_LANG || sources.length === 0) return unchanged;
  const known = await cachedTranslations(sources, language);
  const missing = sources.filter((source) => !known.has(source));
  if (missing.length > 0) {
    const fresh = await Promise.race([translationsFor(missing, language).catch(() => null), giveUpAfter(waitMs)]);
    for (const [source, translated] of fresh ?? []) known.set(source, translated);
  }
  return (name) => known.get(name) ?? name;
}

export function namesByLanguage(names: (string | null | undefined)[], waitMs = SEND_WAIT_MS): (language: string) => Promise<NameOf> {
  const byLanguage = new Map<string, Promise<NameOf>>();
  return (language) => {
    const known = byLanguage.get(language);
    if (known) return known;
    const pending = namesIn(language, names, waitMs);
    byLanguage.set(language, pending);
    return pending;
  };
}
