import type { Request } from 'express';
import { EMAIL_LANGUAGES, type EmailLanguage } from '../models/Organization';
import { readLang } from './requestLang';

export function emailLanguageOf(organization: { emailLanguage?: unknown } | null | undefined): EmailLanguage {
  const value = organization?.emailLanguage;
  return EMAIL_LANGUAGES.find((language) => language === value) ?? 'he';
}

export function parseEmailLanguage(value: unknown): EmailLanguage | null {
  return EMAIL_LANGUAGES.find((language) => language === value) ?? null;
}

export function exportLanguageOf(req: Pick<Request, 'headers' | 'query'>): EmailLanguage {
  return parseEmailLanguage(readLang(req)) ?? 'he';
}
