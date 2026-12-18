import type { Types } from 'mongoose';
import { Activity, LearningProcess, WeeklyActivity, type IWeeklyLearning } from '../../models';
import { nextSendTime, retestSendAt } from './schedule';
import { inWholeMinutes, LEARNING_LIMITS, REFRESH_LIMITS, sanitizeLearningSettings, type WholeRange } from './settings';
import { COMPANY_LEARNING_KEYS, LEARNING_CHANNELS, MAX_RETEST_HOURS, OPEN_STATUSES, RETEST_FORMATS, type CompanyLearningExtras, type CompanyLearningKey, type LearningSettings, type LearningStatus } from './types';

const WAITING_FOR_RETEST: LearningStatus[] = ['scheduled', 'lesson_sent'];
export const MIN_RESCHEDULE_MS = 60 * 60_000;

interface OpenProcess {
  status: LearningStatus;
  lesson?: unknown;
  lessonSentAt?: Date | null;
  retest?: { scheduledAt?: Date | null };
}

export function liveRetestAt(proc: OpenProcess, settings: Pick<LearningSettings, 'daysUntilRetest' | 'sendHour'> & { hoursUntilRetest?: number }, now: Date): Date | null {
  if (!WAITING_FOR_RETEST.includes(proc.status) || !proc.lesson || !proc.retest?.scheduledAt) return null;
  const planned = retestSendAt(proc.lessonSentAt ? new Date(proc.lessonSentAt) : now, settings);
  const earliest = Math.min(new Date(proc.retest.scheduledAt).getTime(), now.getTime() + MIN_RESCHEDULE_MS);
  return planned.getTime() >= earliest ? planned : nextSendTime(new Date(earliest));
}

function wholeIn(raw: unknown, [min, max]: WholeRange): number | null {
  const value = Number(raw);
  return Number.isInteger(value) && value >= min && value <= max ? value : null;
}

const given = (raw: unknown): boolean => raw !== undefined && raw !== null;
const wholeNumberIn = (raw: unknown, range: WholeRange): boolean => typeof raw === 'number' && wholeIn(raw, range) !== null;

function retestHours(raw: unknown): number | null {
  const hours = Number(raw ?? 0);
  return hours >= 0 && hours <= MAX_RETEST_HOURS ? inWholeMinutes(hours, MAX_RETEST_HOURS) : null;
}

function validRefresh(raw: unknown): boolean {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const refresh = raw as Record<string, unknown>;
  return typeof refresh.enabled === 'boolean'
    && (!given(refresh.afterDays) || wholeNumberIn(refresh.afterDays, REFRESH_LIMITS.afterDays))
    && (!given(refresh.questions) || wholeNumberIn(refresh.questions, REFRESH_LIMITS.questions));
}

function validExtra(key: CompanyLearningKey, value: unknown): boolean {
  switch (key) {
    case 'refresh':
      return validRefresh(value);
    case 'channel':
      return (LEARNING_CHANNELS as readonly unknown[]).includes(value);
    case 'retestFormat':
      return (RETEST_FORMATS as readonly unknown[]).includes(value);
    case 'requireApproval':
    case 'webSearch':
    case 'lessonMedia':
      return typeof value === 'boolean';
    default:
      return wholeNumberIn(value, LEARNING_LIMITS[key]);
  }
}

export function companyExtras(input: Record<string, unknown>): CompanyLearningExtras {
  const sanitized = sanitizeLearningSettings(input);
  const extras: Record<string, unknown> = {};
  for (const key of COMPANY_LEARNING_KEYS) {
    if (given(input[key])) extras[key] = sanitized[key];
  }
  return extras as CompanyLearningExtras;
}

export type LearningField = 'enabled' | 'passMark' | 'daysUntilRetest' | 'hoursUntilRetest' | CompanyLearningKey;
export type LearningCheck = { learning: IWeeklyLearning; invalid?: undefined } | { learning?: undefined; invalid: LearningField };

export function checkLearning(raw: unknown): LearningCheck {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const passMark = wholeIn(input.passMark, LEARNING_LIMITS.passMark);
  const daysUntilRetest = wholeIn(input.daysUntilRetest, LEARNING_LIMITS.daysUntilRetest);
  const hoursUntilRetest = retestHours(input.hoursUntilRetest);
  if (typeof input.enabled !== 'boolean') return { invalid: 'enabled' };
  if (passMark === null) return { invalid: 'passMark' };
  if (daysUntilRetest === null) return { invalid: 'daysUntilRetest' };
  if (hoursUntilRetest === null) return { invalid: 'hoursUntilRetest' };
  const badExtra = COMPANY_LEARNING_KEYS.find((key) => given(input[key]) && !validExtra(key, input[key]));
  if (badExtra) return { invalid: badExtra };
  return { learning: { enabled: input.enabled, passMark, daysUntilRetest, hoursUntilRetest, ...companyExtras(input) } };
}

export function parseWeeklyLearning(raw: unknown): IWeeklyLearning | null {
  return checkLearning(raw).learning ?? null;
}

export const sameLearning = (a: IWeeklyLearning, b: IWeeklyLearning): boolean =>
  a.enabled === b.enabled && a.passMark === b.passMark && a.daysUntilRetest === b.daysUntilRetest && (a.hoursUntilRetest ?? 0) === (b.hoursUntilRetest ?? 0)
  && COMPANY_LEARNING_KEYS.every((key) => JSON.stringify(a[key] ?? null) === JSON.stringify(b[key] ?? null));

export async function applyLearning(organizationId: Types.ObjectId, learning: IWeeklyLearning, contactEmail: string | undefined, now = new Date(), audience?: string): Promise<{ activities: number; processes: number }> {
  const weekly = await WeeklyActivity.find({ organizationId, status: { $in: ['published', 'planned'] }, activityId: { $exists: true }, ...(audience !== undefined && { audience }) }, { activityId: 1 }).lean();
  const activityIds = weekly.flatMap((w) => (w.activityId ? [w.activityId] : []));
  const activities = await Activity.find({ _id: { $in: activityIds } }, { learning: 1 }).lean();
  for (const activity of activities) {
    const current = activity.learning ?? {};
    const next = sanitizeLearningSettings({ ...current, ...learning, contactEmail: activity.learning?.contactEmail || contactEmail });
    await Activity.updateOne({ _id: activity._id }, { $set: { learning: next } });
  }
  const extras = companyExtras({ ...learning });
  const processes = await LearningProcess.find({ activityId: { $in: activityIds }, status: { $in: OPEN_STATUSES } }, { status: 1, settings: 1, lesson: 1, lessonSentAt: 1, retest: 1 }).lean();
  for (const proc of processes) {
    const settings = { ...proc.settings, ...extras, passMark: learning.passMark, daysUntilRetest: learning.daysUntilRetest, hoursUntilRetest: learning.hoursUntilRetest ?? 0 };
    const retestAt = liveRetestAt(proc, settings, now);
    const carried = Object.fromEntries(Object.entries(extras).map(([key, value]) => [`settings.${key}`, value]));
    await LearningProcess.updateOne(
      { _id: proc._id, status: proc.status },
      { $set: { ...carried, 'settings.passMark': settings.passMark, 'settings.daysUntilRetest': settings.daysUntilRetest, 'settings.hoursUntilRetest': settings.hoursUntilRetest, ...(retestAt && { 'retest.scheduledAt': retestAt }) } },
    );
  }
  return { activities: activities.length, processes: processes.length };
}
