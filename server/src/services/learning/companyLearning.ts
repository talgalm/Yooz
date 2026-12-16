import type { Types } from 'mongoose';
import { Activity, LearningProcess, WeeklyActivity, type IWeeklyLearning } from '../../models';
import { retestSendAt } from './schedule';
import { inWholeMinutes, sanitizeLearningSettings } from './settings';
import { MAX_RETEST_HOURS, OPEN_STATUSES, type LearningSettings, type LearningStatus } from './types';

const WAITING_FOR_RETEST: LearningStatus[] = ['scheduled', 'lesson_sent'];

interface OpenProcess {
  status: LearningStatus;
  lesson?: unknown;
  lessonSentAt?: Date | null;
  retest?: { scheduledAt?: Date | null };
}

export function liveRetestAt(proc: OpenProcess, settings: Pick<LearningSettings, 'daysUntilRetest' | 'sendHour'> & { hoursUntilRetest?: number }, now: Date): Date | null {
  if (!WAITING_FOR_RETEST.includes(proc.status) || !proc.lesson || !proc.retest?.scheduledAt) return null;
  return retestSendAt(proc.lessonSentAt ? new Date(proc.lessonSentAt) : now, settings);
}

function wholeIn(raw: unknown, min: number, max: number): number | null {
  const value = Number(raw);
  return Number.isInteger(value) && value >= min && value <= max ? value : null;
}

export function parseWeeklyLearning(raw: unknown): IWeeklyLearning | null {
  const input = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const passMark = wholeIn(input.passMark, 1, 100);
  const daysUntilRetest = wholeIn(input.daysUntilRetest, 0, 14);
  const hours = Number(input.hoursUntilRetest ?? 0);
  const hoursUntilRetest = hours >= 0 && hours <= MAX_RETEST_HOURS ? inWholeMinutes(hours, MAX_RETEST_HOURS) : null;
  if (typeof input.enabled !== 'boolean' || passMark === null || daysUntilRetest === null || hoursUntilRetest === null) return null;
  return { enabled: input.enabled, passMark, daysUntilRetest, hoursUntilRetest };
}

export const sameLearning = (a: IWeeklyLearning, b: IWeeklyLearning): boolean =>
  a.enabled === b.enabled && a.passMark === b.passMark && a.daysUntilRetest === b.daysUntilRetest && (a.hoursUntilRetest ?? 0) === (b.hoursUntilRetest ?? 0);

export async function applyLearning(organizationId: Types.ObjectId, learning: IWeeklyLearning, contactEmail: string | undefined, now = new Date(), audience?: string): Promise<{ activities: number; processes: number }> {
  const weekly = await WeeklyActivity.find({ organizationId, status: { $in: ['published', 'planned'] }, activityId: { $exists: true }, ...(audience !== undefined && { audience }) }, { activityId: 1 }).lean();
  const activityIds = weekly.flatMap((w) => (w.activityId ? [w.activityId] : []));
  const activities = await Activity.find({ _id: { $in: activityIds } }, { learning: 1 }).lean();
  for (const activity of activities) {
    const current = activity.learning ?? {};
    const next = sanitizeLearningSettings({ ...current, ...learning, contactEmail: activity.learning?.contactEmail || contactEmail });
    await Activity.updateOne({ _id: activity._id }, { $set: { learning: next } });
  }
  const processes = await LearningProcess.find({ activityId: { $in: activityIds }, status: { $in: OPEN_STATUSES } }, { status: 1, settings: 1, lesson: 1, lessonSentAt: 1, retest: 1 }).lean();
  for (const proc of processes) {
    const settings = { ...proc.settings, passMark: learning.passMark, daysUntilRetest: learning.daysUntilRetest, hoursUntilRetest: learning.hoursUntilRetest ?? 0 };
    const retestAt = liveRetestAt(proc, settings, now);
    await LearningProcess.updateOne(
      { _id: proc._id, status: proc.status },
      { $set: { 'settings.passMark': settings.passMark, 'settings.daysUntilRetest': settings.daysUntilRetest, 'settings.hoursUntilRetest': settings.hoursUntilRetest, ...(retestAt && { 'retest.scheduledAt': retestAt }) } },
    );
  }
  return { activities: activities.length, processes: processes.length };
}
