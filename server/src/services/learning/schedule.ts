import { israelDayString, startOfIsraelDay } from '../../utils/israelTime';
import type { LearningSettings } from './types';

const HOUR_MS = 60 * 60 * 1000;

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function israelDayAt(base: Date, daysAhead: number, hour: number): Date {
  const day = addDays(israelDayString(base), daysAhead);
  return new Date(startOfIsraelDay(day).getTime() + hour * HOUR_MS);
}

export function retestSendAt(lessonAt: Date, settings: Pick<LearningSettings, 'daysUntilRetest' | 'sendHour'> & { hoursUntilRetest?: number }): Date {
  if (settings.hoursUntilRetest) return new Date(lessonAt.getTime() + settings.hoursUntilRetest * HOUR_MS);
  if (settings.daysUntilRetest === 0) return lessonAt;
  return israelDayAt(lessonAt, settings.daysUntilRetest, settings.sendHour);
}

export function retestDueAt(sentAt: Date, settings: Pick<LearningSettings, 'daysToComplete' | 'sendHour'>): Date {
  return israelDayAt(sentAt, settings.daysToComplete, settings.sendHour);
}

export function reminderAt(dueAt: Date, settings: Pick<LearningSettings, 'reminderHoursBefore'>): Date | null {
  return settings.reminderHoursBefore > 0 ? new Date(dueAt.getTime() - settings.reminderHoursBefore * HOUR_MS) : null;
}

export const PERSONAL_AREA_GRACE_DAYS = 30;

export function personalAreaOpen(processes: { status: string; closedAt?: Date | null }[], openStatuses: readonly string[], now = new Date()): boolean {
  if (processes.some((p) => openStatuses.includes(p.status))) return true;
  const lastClosed = Math.max(0, ...processes.map((p) => (p.closedAt ? new Date(p.closedAt).getTime() : 0)));
  return lastClosed > 0 && now.getTime() - lastClosed <= PERSONAL_AREA_GRACE_DAYS * 24 * HOUR_MS;
}
