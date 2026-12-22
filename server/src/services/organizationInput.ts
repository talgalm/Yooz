import { WEB_SEARCH_LEVELS, type IWeeklyLearning, type WebSearchLevel } from '../models';
import type { EmailLanguage } from '../models/Organization';
import { parseEmailLanguage } from '../utils/organizationLanguage';
import { loginEmail, loginPhone, type WorkerLanguage } from './workerAccounts';
import { isWorkerLanguage } from './workerLanguage';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const COLOR_RE = /^#[0-9a-f]{6}$/;
const CLEARABLE_FIELDS = ['color', 'industry'] as const;

export const MIN_RETEST_MINUTES = 5;
export const MAX_WORKER_NAME = 80;

export interface OrganizationBody {
  name?: unknown;
  contactEmail?: unknown;
  customerEmails?: unknown;
  webSearchDefault?: unknown;
  color?: unknown;
  industry?: unknown;
  emailLanguage?: unknown;
  workerLanguage?: unknown;
}

export interface OrganizationValue {
  name: string;
  contactEmail?: string | null;
  customerEmails: string[];
  webSearchDefault: WebSearchLevel;
  color?: string;
  industry?: string;
  emailLanguage: EmailLanguage;
  workerLanguage?: EmailLanguage;
}

export function parseOrganizationBody(body: OrganizationBody): { value?: OrganizationValue; error?: string } {
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  if (name.length < 2 || name.length > 100) return { error: 'name must be 2-100 characters' };
  const contactEmail = body.contactEmail === undefined ? undefined : (typeof body.contactEmail === 'string' ? body.contactEmail.trim().toLowerCase() : '') || null;
  if (contactEmail && !EMAIL_RE.test(contactEmail)) return { error: 'contactEmail is not a valid email' };
  const customerEmails = Array.isArray(body.customerEmails)
    ? [...new Set(body.customerEmails.map((e) => String(e).trim().toLowerCase()).filter(Boolean))]
    : [];
  if (customerEmails.some((e) => !EMAIL_RE.test(e))) return { error: 'customerEmails contains an invalid email' };
  const webSearchDefault = (WEB_SEARCH_LEVELS as readonly string[]).includes(String(body.webSearchDefault))
    ? body.webSearchDefault as WebSearchLevel
    : 'off';
  const color = typeof body.color === 'string' ? body.color.trim().toLowerCase() : '';
  if (color && !COLOR_RE.test(color)) return { error: 'color must be a #rrggbb value' };
  const industry = typeof body.industry === 'string' ? body.industry.trim() : '';
  if (industry.length > 60) return { error: 'industry must be up to 60 characters' };
  const emailLanguage = body.emailLanguage === undefined || body.emailLanguage === null || body.emailLanguage === '' ? 'he' : parseEmailLanguage(body.emailLanguage);
  if (!emailLanguage) return { error: 'emailLanguage must be he or en' };
  const workerLanguage = body.workerLanguage === undefined ? undefined : parseEmailLanguage(body.workerLanguage);
  if (workerLanguage === null) return { error: 'workerLanguage must be he or en' };
  return { value: { name, contactEmail, customerEmails, webSearchDefault, color: color || undefined, industry: industry || undefined, emailLanguage, workerLanguage } };
}

export function organizationUpdate(value: OrganizationValue): { $set: Record<string, unknown>; $unset?: Record<string, 1> } {
  const $set = Object.fromEntries(Object.entries(value).filter(([, field]) => field !== undefined && field !== null));
  const cleared: string[] = [...(value.contactEmail === null ? ['contactEmail'] : []), ...CLEARABLE_FIELDS.filter((field) => value[field] === undefined)];
  return cleared.length > 0 ? { $set, $unset: Object.fromEntries(cleared.map((field) => [field, 1 as const])) } : { $set };
}

type UnitDraft = { name: string; departments: { name: string }[] };

const sameNameKey = (name: string): string => name.trim().toLocaleLowerCase();

function firstRepeat(names: string[]): string | null {
  const seen = new Set<string>();
  for (const name of names) {
    const key = sameNameKey(name);
    if (seen.has(key)) return name.trim();
    seen.add(key);
  }
  return null;
}

export function duplicateUnitName(sites: UnitDraft[]): string | null {
  return firstRepeat(sites.map((site) => site.name)) ?? sites.reduce<string | null>((found, site) => found ?? firstRepeat(site.departments.map((d) => d.name)), null);
}

export function retestDelayTooShort(learning: Pick<IWeeklyLearning, 'daysUntilRetest' | 'hoursUntilRetest'>): boolean {
  const hours = learning.hoursUntilRetest ?? 0;
  return hours > 0 && Math.round(hours * 60) < MIN_RETEST_MINUTES;
}

export interface WorkerContact {
  name: string;
  email?: string | null;
  phone?: string | null;
  username?: string | null;
}

export interface WorkerContactInput {
  name?: unknown;
  email?: unknown;
  phone?: unknown;
}

export type WorkerContactProblem = 'invalid_name' | 'invalid_email' | 'invalid_phone' | 'contact_required' | 'login_contact_required';

export interface NewWorker {
  name: string;
  email: string | null;
  phone: string | null;
  language?: WorkerLanguage;
}

export function newWorkerInput(input: WorkerContactInput & { language?: unknown }): NewWorker | { error: WorkerContactProblem | 'invalid_language' } {
  const change = workerContactChange({ name: '' }, { name: input.name ?? '', email: input.email, phone: input.phone });
  if ('error' in change) return change;
  const chosenLanguage = input.language !== undefined && input.language !== null && input.language !== '';
  if (chosenLanguage && !isWorkerLanguage(input.language)) return { error: 'invalid_language' };
  const { name, email, phone } = change.next;
  return { name, email, phone, ...(isWorkerLanguage(input.language) && { language: input.language }) };
}

export interface WorkerContactChange {
  next: { name: string; email: string | null; phone: string | null; username: string | null };
  update: { $set: Record<string, string>; $unset?: Record<string, 1> };
}

function contactField(raw: unknown, current: string | null, parse: (value: unknown) => string | null): string | null | undefined {
  if (raw === undefined) return current;
  if (raw === null || (typeof raw === 'string' && raw.trim() === '')) return null;
  return parse(raw) ?? undefined;
}

export function workerContactChange(current: WorkerContact, input: WorkerContactInput): WorkerContactChange | { error: WorkerContactProblem } {
  const name = input.name === undefined ? current.name : typeof input.name === 'string' ? input.name.trim() : '';
  if (!name || name.length > MAX_WORKER_NAME) return { error: 'invalid_name' };
  const email = contactField(input.email, current.email ?? null, loginEmail);
  if (email === undefined) return { error: 'invalid_email' };
  const phone = contactField(input.phone, current.phone ?? null, loginPhone);
  if (phone === undefined) return { error: 'invalid_phone' };
  if (!email && !phone) return { error: 'contact_required' };
  let username = current.username ?? null;
  if (username && username === current.email && email !== current.email) username = email;
  else if (username && username === current.phone && phone !== current.phone) username = phone;
  if (current.username && !username) return { error: 'login_contact_required' };
  const values: Record<string, string | null> = { name, email, phone, username };
  const $set = Object.fromEntries(Object.entries(values).filter((entry): entry is [string, string] => entry[1] !== null));
  const cleared = Object.keys(values).filter((key) => values[key] === null && (current as unknown as Record<string, unknown>)[key]);
  return {
    next: { name, email, phone, username },
    update: cleared.length > 0 ? { $set, $unset: Object.fromEntries(cleared.map((key) => [key, 1 as const])) } : { $set },
  };
}
