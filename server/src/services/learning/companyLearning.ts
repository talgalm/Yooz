import type { Types } from 'mongoose';
import { Activity, LearningProcess, WeeklyActivity, type IWeeklyLearning } from '../../models';
import { retestSendAt } from './schedule';
import { sanitizeLearningSettings } from './settings';
import { OPEN_STATUSES, type LearningSettings, type LearningStatus } from './types';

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

export async function applyCompanyLearning(organizationId: Types.ObjectId, learning: IWeeklyLearning, contactEmail: string | undefined, now = new Date()): Promise<{ activities: number; processes: number }> {
  const weekly = await WeeklyActivity.find({ organizationId, status: 'published', activityId: { $exists: true } }, { activityId: 1 }).lean();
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
