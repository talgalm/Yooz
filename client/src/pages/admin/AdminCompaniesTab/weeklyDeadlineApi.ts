import { adminApiFetch } from '../../../utils/adminApi';

export interface WeeklyDeadline {
  daysToComplete: number;
  reminderHoursBefore: number;
  reportMissed: boolean;
}

export const DEFAULT_WEEKLY_DEADLINE: WeeklyDeadline = { daysToComplete: 6, reminderHoursBefore: 24, reportMissed: true };
export const MAX_DAYS_TO_COMPLETE = 14;
export const MAX_REMINDER_HOURS = 72;

export const sameDeadline = (a: WeeklyDeadline, b: WeeklyDeadline): boolean =>
  a.daysToComplete === b.daysToComplete && a.reminderHoursBefore === b.reminderHoursBefore && a.reportMissed === b.reportMissed;

export const saveCompanyWeeklyDeadline = (id: string, deadline: WeeklyDeadline) =>
  adminApiFetch<{ weeklyDeadline: WeeklyDeadline }>(`/api/admin/organizations/${encodeURIComponent(id)}/weekly-deadline`, { method: 'PUT', body: JSON.stringify(deadline) });
