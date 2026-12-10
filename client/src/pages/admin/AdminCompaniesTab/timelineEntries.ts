import type { PastWeek, UpcomingWeek, WeeklySchedule } from './weeklyApi';

export type TimelineEntry =
  | { kind: 'past'; week: PastWeek }
  | { kind: 'today' }
  | { kind: 'upcoming'; week: UpcomingWeek; first: boolean };

export const PAST_SHOWN = 4;

export function timelineEntries(schedule: Pick<WeeklySchedule, 'past' | 'upcoming'>, pastShown: number): { entries: TimelineEntry[]; hiddenPast: number } {
  const past = schedule.past.slice(0, pastShown).reverse();
  const entries: TimelineEntry[] = past.map((week) => ({ kind: 'past', week }));
  if (past.length > 0 || schedule.upcoming.length > 0) entries.push({ kind: 'today' });
  schedule.upcoming.forEach((week, position) => entries.push({ kind: 'upcoming', week, first: position === 0 }));
  return { entries, hiddenPast: Math.max(0, schedule.past.length - pastShown) };
}
