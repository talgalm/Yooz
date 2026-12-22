import { DEFAULT_LANG, isLanguage, type Lang } from '../../utils/languages';
import { en } from './en';
import { he } from './he';
import type { MessageTexts } from './types';

export type { LessonOpening, MessageTexts, TestSms } from './types';

export const MESSAGE_TEXTS: Record<Lang, MessageTexts> = { he, en };

export function textsFor(language: string): MessageTexts {
  return MESSAGE_TEXTS[isLanguage(language) ? language : DEFAULT_LANG];
}
