import type { IOrganization, IWeeklyDeadline } from '../../models';
import { israelHour } from '../../utils/israelTime';
import { WHOLE_COMPANY } from '../audience';
import { israelDayAt, reminderSendAt, RETEST_FINISH_GRACE_MS, retestClosesAt } from '../learning/schedule';

export const DEFAULT_WEEKLY_DEADLINE: IWeeklyDeadline = { daysToComplete: 6, reminderHoursBefore: 24, reportMissed: true };
export const WEEKLY_FINISH_GRACE_MS = RETEST_FINISH_GRACE_MS;
export const MAX_DAYS_TO_COMPLETE = 14;
export const MAX_REMINDER_HOURS = 72;
export const MISSED_LISTED = 200;

type DeadlineHolder = Pick<IOrganization, 'weeklyDeadline' | 'weeklyPlan' | 'weeklyPlans'>;

function wholeIn(raw: unknown, min: number, max: number): number | null {
  const value = Number(raw);
  return raw !== null && raw !== '' && Number.isInteger(value) && value >= min && value <= max ? value : null;
}

export function parseWeeklyDeadline(raw: unknown): IWeeklyDeadline | null {
  if (!raw || typeof raw !== 'object') return null;
  const input = raw as Record<string, unknown>;
  const daysToComplete = wholeIn(input.daysToComplete, 0, MAX_DAYS_TO_COMPLETE);
  const reminderHoursBefore = wholeIn(input.reminderHoursBefore, 0, MAX_REMINDER_HOURS);
  if (daysToComplete === null || reminderHoursBefore === null || typeof input.reportMissed !== 'boolean') return null;
  return { daysToComplete, reminderHoursBefore, reportMissed: input.reportMissed };
}

export function parsePlanDeadline(raw: unknown): { deadline: IWeeklyDeadline | null | undefined } | null {
  if (raw === undefined) return { deadline: undefined };
  if (raw === null) return { deadline: null };
  const deadline = parseWeeklyDeadline(raw);
  return deadline ? { deadline } : null;
}

function storedDeadline(stored: Partial<IWeeklyDeadline> | null | undefined): IWeeklyDeadline {
  return {
    daysToComplete: wholeIn(stored?.daysToComplete, 0, MAX_DAYS_TO_COMPLETE) ?? DEFAULT_WEEKLY_DEADLINE.daysToComplete,
    reminderHoursBefore: wholeIn(stored?.reminderHoursBefore, 0, MAX_REMINDER_HOURS) ?? DEFAULT_WEEKLY_DEADLINE.reminderHoursBefore,
    reportMissed: typeof stored?.reportMissed === 'boolean' ? stored.reportMissed : DEFAULT_WEEKLY_DEADLINE.reportMissed,
  };
}

export function companyDeadline(organization: Pick<IOrganization, 'weeklyDeadline'>): IWeeklyDeadline {
  return storedDeadline(organization.weeklyDeadline);
}

export function ownDeadline(organization: DeadlineHolder, audience: string): IWeeklyDeadline | null {
  const plan = audience === WHOLE_COMPANY ? organization.weeklyPlan : organization.weeklyPlans?.find((p) => p.audience === audience);
  return plan?.deadline ? storedDeadline(plan.deadline) : null;
}

export function deadlineFor(organization: DeadlineHolder, audience: string): IWeeklyDeadline {
  return ownDeadline(organization, audience) ?? companyDeadline(organization);
}

export function weeklyDueAt(publishedAt: Date, daysToComplete: number): Date | null {
  return daysToComplete > 0 ? israelDayAt(publishedAt, daysToComplete, israelHour(publishedAt)) : null;
}

export interface PublishedDeadline {
  dueAt?: Date;
  remindAt?: Date;
  reportMissed?: boolean;
}

export function publishedDeadline(deadline: IWeeklyDeadline, publishedAt: Date, notifyWorkers: boolean): PublishedDeadline {
  const dueAt = weeklyDueAt(publishedAt, deadline.daysToComplete);
  if (!dueAt || dueAt <= publishedAt) return {};
  const remindAt = notifyWorkers ? reminderSendAt(dueAt, deadline, publishedAt) : null;
  return { dueAt, reportMissed: deadline.reportMissed, ...(remindAt && { remindAt }) };
}

export function weeklyClosesAt(dueAt: Date | null | undefined, startedAt: Date | null | undefined): Date | null {
  return retestClosesAt({ dueAt, startedAt });
}

export function weeklyOpenFor(dueAt: Date | null | undefined, startedAt: Date | null | undefined, now: Date): boolean {
  const closesAt = weeklyClosesAt(dueAt, startedAt);
  return !closesAt || now < closesAt;
}

export function closingCutoff(now: Date): Date {
  return new Date(now.getTime() - WEEKLY_FINISH_GRACE_MS);
}

interface DeadlineRow {
  status: string;
  dueAt?: Date | null;
  missed?: number | null;
  reminderSentAt?: Date | null;
  reminded?: number | null;
  reportedAt?: Date | null;
}

export interface WeekDeadlineView {
  dueAt: Date | null;
  closed: boolean;
  missed: number | null;
  reminded: number | null;
  reported: boolean;
}

export function weekDeadlineView(row: DeadlineRow, done: number, workers: number, now: Date): WeekDeadlineView {
  if (row.status !== 'published' || !row.dueAt) return { dueAt: null, closed: false, missed: null, reminded: null, reported: false };
  const closed = row.dueAt <= now;
  return {
    dueAt: row.dueAt,
    closed,
    missed: closed ? row.missed ?? Math.max(0, workers - done) : null,
    reminded: row.reminderSentAt ? row.reminded ?? 0 : null,
    reported: Boolean(row.reportedAt),
  };
}

export function weeklyStartStatus(code: string): number {
  if (code === 'closed') return 410;
  if (code === 'already_done') return 409;
  return 404;
}

export interface MissedWorker {
  name: string;
  unit: string | null;
}

export function bySite<T extends { siteId?: unknown }>(workers: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const worker of workers) {
    const key = worker.siteId ? String(worker.siteId) : '';
    groups.set(key, [...(groups.get(key) ?? []), worker]);
  }
  return groups;
}

export function missedList<T extends { _id: unknown; name: string }>(workers: T[], doneIds: Set<string>, unitOf: (worker: T) => string | null): MissedWorker[] {
  return workers
    .filter((worker) => !doneIds.has(String(worker._id)))
    .map((worker) => ({ name: worker.name, unit: unitOf(worker) }))
    .sort((a, b) => (a.unit ?? '').localeCompare(b.unit ?? '', 'he') || a.name.localeCompare(b.name, 'he'));
}
