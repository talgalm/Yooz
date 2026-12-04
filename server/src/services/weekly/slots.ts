import type { IWeeklyPlan } from '../../models/Organization';
import { israelDayString, israelTimeOn } from '../../utils/israelTime';
import { addDays } from '../learning/schedule';

export const LATE_LIMIT_MS = 12 * 60 * 60 * 1000;
export const UPCOMING_WEEKS = 4;

type PlanTime = Pick<IWeeklyPlan, 'dayOfWeek' | 'hour'>;

function weekdayOf(day: string): number {
  return new Date(`${day}T12:00:00Z`).getUTCDay();
}

export function slotOn(day: string, plan: PlanTime): Date | null {
  return weekdayOf(day) === plan.dayOfWeek ? israelTimeOn(day, plan.hour) : null;
}

export function upcomingSlots(plan: PlanTime, now: Date, count = UPCOMING_WEEKS): Date[] {
  const today = israelDayString(now);
  const slots: Date[] = [];
  for (let offset = 0; slots.length < count && offset <= count * 7 + 7; offset++) {
    const slot = slotOn(addDays(today, offset), plan);
    if (slot && slot > now) slots.push(slot);
  }
  return slots;
}

export function dueSlot(plan: PlanTime & Pick<IWeeklyPlan, 'enabledAt'>, now: Date): Date | null {
  const today = israelDayString(now);
  for (const offset of [0, -1]) {
    const slot = slotOn(addDays(today, offset), plan);
    if (!slot || slot > now || now.getTime() - slot.getTime() > LATE_LIMIT_MS) continue;
    if (plan.enabledAt && slot < new Date(plan.enabledAt)) continue;
    return slot;
  }
  return null;
}

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function publishTimeFor(slot: Date, day: unknown, hour: unknown, now: Date): Date | null {
  if (typeof day !== 'string' || !DAY_RE.test(day) || typeof hour !== 'number' || !Number.isInteger(hour) || hour < 0 || hour > 23) return null;
  const at = israelTimeOn(day, hour);
  if (Number.isNaN(at.getTime()) || at <= now) return null;
  if (Math.abs(at.getTime() - slot.getTime()) >= WEEK_MS) return null;
  return at;
}

export function isDue(at: Date, now: Date): boolean {
  return at <= now && now.getTime() - at.getTime() <= LATE_LIMIT_MS;
}

export function shiftSlot(previous: Date, plan: PlanTime): Date {
  const day = israelDayString(previous);
  for (let offset = -3; offset <= 3; offset++) {
    const slot = slotOn(addDays(day, offset), plan);
    if (slot) return slot;
  }
  return previous;
}
