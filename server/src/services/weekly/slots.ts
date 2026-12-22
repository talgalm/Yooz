import type { IWeeklyPlan } from '../../models/Organization';
import { israelDayString, israelTimeOn } from '../../utils/israelTime';
import { addDays } from '../learning/schedule';

export const LATE_LIMIT_MS = 12 * 60 * 60 * 1000;
export const UPCOMING_WEEKS = 4;

type PlanTime = Pick<IWeeklyPlan, 'daysOfWeek' | 'hour'> & Partial<Pick<IWeeklyPlan, 'weeks' | 'enabledAt'>>;

function weekdayOf(day: string): number {
  return new Date(`${day}T12:00:00Z`).getUTCDay();
}

export function publishDays(days: unknown, legacyDay?: unknown): number[] {
  const picked = Array.isArray(days) ? days.filter((day): day is number => Number.isInteger(day) && day >= 0 && day <= 6) : [];
  if (picked.length > 0) return [...new Set(picked)].sort((a, b) => a - b);
  return Number.isInteger(legacyDay) && (legacyDay as number) >= 0 && (legacyDay as number) <= 6 ? [legacyDay as number] : [0];
}

export function slotOn(day: string, plan: PlanTime): Date | null {
  return plan.daysOfWeek.includes(weekdayOf(day)) ? israelTimeOn(day, plan.hour) : null;
}

function slotsAfter(plan: PlanTime, from: Date, count: number): Date[] {
  const today = israelDayString(from);
  const slots: Date[] = [];
  for (let offset = 0; slots.length < count && offset <= count * 7 + 7; offset++) {
    const slot = slotOn(addDays(today, offset), plan);
    if (slot && slot > from) slots.push(slot);
  }
  return slots;
}

export function lastSlot(plan: PlanTime): Date | null {
  if (!plan.weeks || !plan.enabledAt) return null;
  return slotsAfter(plan, new Date(plan.enabledAt), plan.weeks * plan.daysOfWeek.length).at(-1) ?? null;
}

export function upcomingSlots(plan: PlanTime, now: Date, count = UPCOMING_WEEKS): Date[] {
  const end = lastSlot(plan);
  return slotsAfter(plan, now, count).filter((slot) => !end || slot <= end);
}

export function dueSlot(plan: PlanTime, now: Date): Date | null {
  const today = israelDayString(now);
  const end = lastSlot(plan);
  for (const offset of [0, -1]) {
    const slot = slotOn(addDays(today, offset), plan);
    if (!slot || slot > now || now.getTime() - slot.getTime() > LATE_LIMIT_MS) continue;
    if (plan.enabledAt && slot < new Date(plan.enabledAt)) continue;
    if (end && slot > end) continue;
    return slot;
  }
  return null;
}

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function publishTimeFor(day: unknown, hour: unknown, now: Date): Date | null {
  if (typeof day !== 'string' || !DAY_RE.test(day) || typeof hour !== 'number' || !Number.isInteger(hour) || hour < 0 || hour > 23) return null;
  const at = israelTimeOn(day, hour);
  if (Number.isNaN(at.getTime())) return null;
  return at > now ? at : now;
}

export function nextPublication(slots: Date[], rows: { slot: Date; status: string; publishAt?: Date | null }[], now: Date): Date | null {
  const bySlot = new Map(rows.map((row) => [row.slot.getTime(), row]));
  const moved = rows.flatMap((row) => (row.status === 'planned' && row.publishAt && row.publishAt > now ? [row.publishAt] : []));
  const regular = slots.filter((slot) => {
    const row = bySlot.get(slot.getTime());
    return !row || (row.status === 'planned' && !row.publishAt);
  });
  return [...moved, ...regular].sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
}

export function isDue(at: Date, now: Date): boolean {
  return at <= now && now.getTime() - at.getTime() <= LATE_LIMIT_MS;
}

const NEAREST_FIRST = [0, -1, 1, -2, 2, -3, 3];

export function shiftSlot(previous: Date, plan: PlanTime): Date {
  const day = israelDayString(previous);
  for (const offset of NEAREST_FIRST) {
    const slot = slotOn(addDays(day, offset), plan);
    if (slot) return slot;
  }
  return previous;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function reslotWeeks(rows: { id: string; slot: Date }[], plan: PlanTime, now: Date, taken: Date[]): Map<string, Date | null> {
  const ordered = [...rows].sort((a, b) => a.slot.getTime() - b.slot.getTime());
  const furthest = Math.max(now.getTime(), ...ordered.map((row) => row.slot.getTime()));
  const weeksAhead = Math.ceil((furthest - now.getTime()) / WEEK_MS) + 1;
  const open = upcomingSlots(plan, now, weeksAhead * plan.daysOfWeek.length + rows.length + taken.length + 1);
  const used = new Set(taken.map((slot) => slot.getTime()));
  const placed = new Map<string, Date | null>();
  for (const row of ordered) {
    const target = shiftSlot(row.slot, plan);
    const slot = open.find((candidate) => candidate >= target && !used.has(candidate.getTime())) ?? null;
    if (slot) used.add(slot.getTime());
    placed.set(row.id, slot);
  }
  return placed;
}

export const BUILD_ATTEMPTS = 3;
const RETRY_DELAYS_MS = [10 * 60 * 1000, 30 * 60 * 1000];

export function retryAtFor(attempts: number, dueAt: Date, now: Date, immediate = false): Date | null {
  if (attempts >= BUILD_ATTEMPTS) return null;
  const delay = immediate ? 0 : RETRY_DELAYS_MS[Math.min(Math.max(attempts, 1), RETRY_DELAYS_MS.length) - 1];
  const at = new Date(now.getTime() + delay);
  return isDue(dueAt, at) ? at : null;
}
