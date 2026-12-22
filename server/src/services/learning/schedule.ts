import { israelDayOfWeek, israelDayString, israelHour, israelTimeOn } from '../../utils/israelTime';
import type { LearningSettings } from './types';

const HOUR_MS = 60 * 60 * 1000;
const FRIDAY = 5;
const SATURDAY = 6;

export const QUIET_FROM_HOUR = 21;
export const QUIET_UNTIL_HOUR = 8;
export const SHABBAT_FROM_HOUR = 14;
export const RETEST_FINISH_GRACE_MS = 2 * HOUR_MS;

export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function israelDayAt(base: Date, daysAhead: number, hour: number): Date {
  return israelTimeOn(addDays(israelDayString(base), daysAhead), hour);
}

function sendBlockedUntil(at: Date): Date | null {
  const day = israelDayString(at);
  const weekday = israelDayOfWeek(at);
  const hour = israelHour(at);
  if (weekday === FRIDAY && hour >= SHABBAT_FROM_HOUR) return israelTimeOn(addDays(day, 2), QUIET_UNTIL_HOUR);
  if (weekday === SATURDAY) return israelTimeOn(addDays(day, 1), QUIET_UNTIL_HOUR);
  if (hour >= QUIET_FROM_HOUR) return israelTimeOn(addDays(day, 1), QUIET_UNTIL_HOUR);
  if (hour < QUIET_UNTIL_HOUR) return israelTimeOn(day, QUIET_UNTIL_HOUR);
  return null;
}

export function isQuietTime(at: Date): boolean {
  return sendBlockedUntil(at) !== null;
}

export function nextSendTime(at: Date): Date {
  return sendBlockedUntil(at) ?? at;
}

function plannedRetestAt(lessonAt: Date, settings: Pick<LearningSettings, 'daysUntilRetest' | 'sendHour'> & { hoursUntilRetest?: number }): Date {
  if (settings.hoursUntilRetest) return new Date(lessonAt.getTime() + settings.hoursUntilRetest * HOUR_MS);
  if (settings.daysUntilRetest === 0) return lessonAt;
  return israelDayAt(lessonAt, settings.daysUntilRetest, settings.sendHour);
}

export function retestSendAt(lessonAt: Date, settings: Pick<LearningSettings, 'daysUntilRetest' | 'sendHour'> & { hoursUntilRetest?: number }): Date {
  return nextSendTime(plannedRetestAt(lessonAt, settings));
}

export function retestDueAt(sentAt: Date, settings: Pick<LearningSettings, 'daysToComplete' | 'sendHour'>): Date {
  return israelDayAt(sentAt, settings.daysToComplete, settings.sendHour);
}

export function reminderAt(dueAt: Date, settings: Pick<LearningSettings, 'reminderHoursBefore'>): Date | null {
  return settings.reminderHoursBefore > 0 ? new Date(dueAt.getTime() - settings.reminderHoursBefore * HOUR_MS) : null;
}

export function reminderSendAt(dueAt: Date, settings: Pick<LearningSettings, 'reminderHoursBefore'>, sentAt?: Date | null): Date | null {
  const planned = reminderAt(dueAt, settings);
  if (!planned || (sentAt && planned <= sentAt)) return null;
  const at = nextSendTime(planned);
  return at < dueAt ? at : null;
}

export function retestClosesAt(retest: { dueAt?: Date | null; startedAt?: Date | null } | null | undefined): Date | null {
  if (!retest?.dueAt) return null;
  const dueAt = new Date(retest.dueAt);
  const startedAt = retest.startedAt ? new Date(retest.startedAt) : null;
  return startedAt && startedAt < dueAt ? new Date(dueAt.getTime() + RETEST_FINISH_GRACE_MS) : dueAt;
}

export const PERSONAL_AREA_GRACE_DAYS = 30;

export function personalAreaOpen(processes: { status: string; closedAt?: Date | null }[], openStatuses: readonly string[], now = new Date()): boolean {
  if (processes.some((p) => openStatuses.includes(p.status))) return true;
  const lastClosed = Math.max(0, ...processes.map((p) => (p.closedAt ? new Date(p.closedAt).getTime() : 0)));
  return lastClosed > 0 && now.getTime() - lastClosed <= PERSONAL_AREA_GRACE_DAYS * 24 * HOUR_MS;
}
