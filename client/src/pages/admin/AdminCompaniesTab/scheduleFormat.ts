const ZONE = 'Asia/Jerusalem';
const A_SUNDAY = Date.UTC(2026, 10, 29, 12);
const DAY_MS = 24 * 60 * 60 * 1000;

function bareWeekday(name: string): string {
  const words = name.trim().split(/\s+/);
  return words.length === 2 ? words[1] : name;
}

export function weekdayName(dayOfWeek: number, locale: string): string {
  return bareWeekday(new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'long' }).format(new Date(A_SUNDAY + dayOfWeek * DAY_MS)));
}

export function weekdayShort(dayOfWeek: number, locale: string): string {
  return bareWeekday(new Intl.DateTimeFormat(locale, { timeZone: 'UTC', weekday: 'short' }).format(new Date(A_SUNDAY + dayOfWeek * DAY_MS)));
}

export function weekdayOf(iso: string, locale: string): string {
  return bareWeekday(new Intl.DateTimeFormat(locale, { timeZone: ZONE, weekday: 'long' }).format(new Date(iso)));
}

export function dayMonthOf(iso: string, locale: string): string {
  const parts = new Intl.DateTimeFormat(locale, { timeZone: ZONE, day: 'numeric', month: 'numeric' }).formatToParts(new Date(iso));
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find((p) => p.type === type)?.value ?? '';
  return `${part('day')}.${part('month')}`;
}

export function timeOf(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { timeZone: ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(iso));
}

export function hourLabel(hour: number): string {
  return `${String(hour).padStart(2, '0')}:00`;
}

function israelDayStart(date: Date): number {
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
  return Date.parse(`${day}T00:00:00Z`);
}

export function daysUntil(iso: string, now: Date): number {
  return Math.round((israelDayStart(new Date(iso)) - israelDayStart(now)) / DAY_MS);
}

export function israelDayOf(iso: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(iso));
}

export function israelHourOf(iso: string): number {
  return Number(new Intl.DateTimeFormat('en-GB', { timeZone: ZONE, hour: '2-digit', hourCycle: 'h23' }).format(new Date(iso)));
}
