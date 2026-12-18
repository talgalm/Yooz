export type DelayUnit = 'days' | 'hours' | 'minutes';

export interface RetestDelay {
  daysUntilRetest: number;
  hoursUntilRetest?: number;
}

export const MAX_DELAY: Record<DelayUnit, number> = { days: 14, hours: 336, minutes: 1440 };
export const MIN_RETEST_MINUTES = 5;
export const DELAY_PRESETS_MINUTES = [5, 10, 15, 30, 45];

export const delayUnitOf = (hours: number | undefined): DelayUnit => (!hours ? 'days' : Number.isInteger(hours) ? 'hours' : 'minutes');

export function shownDelayUnit(chosen: DelayUnit | null, delay: RetestDelay): DelayUnit {
  const hours = delay.hoursUntilRetest ?? 0;
  const zero = hours === 0 && delay.daysUntilRetest === 0;
  const fits = chosen === 'days' ? hours === 0 : chosen === 'hours' ? Number.isInteger(hours) && (hours > 0 || zero) : chosen === 'minutes' ? hours > 0 || zero : false;
  return chosen && fits ? chosen : delayUnitOf(hours);
}

export function delayAmount(delay: RetestDelay, unit: DelayUnit): number {
  const hours = delay.hoursUntilRetest ?? 0;
  if (unit === 'minutes') return Math.round(hours * 60);
  if (unit === 'hours') return hours;
  return hours ? 0 : delay.daysUntilRetest;
}

export function delayPatch(unit: DelayUnit, amount: number): { daysUntilRetest: number; hoursUntilRetest: number } {
  return unit === 'days' ? { daysUntilRetest: amount, hoursUntilRetest: 0 } : { daysUntilRetest: 0, hoursUntilRetest: unit === 'minutes' ? amount / 60 : amount };
}

export function retestDelayMinutes(delay: RetestDelay): number {
  const hours = delay.hoursUntilRetest ?? 0;
  return hours > 0 ? Math.round(hours * 60) : delay.daysUntilRetest * 24 * 60;
}

export function delayTooShort(delay: RetestDelay): boolean {
  const minutes = retestDelayMinutes(delay);
  return minutes > 0 && minutes < MIN_RETEST_MINUTES;
}
