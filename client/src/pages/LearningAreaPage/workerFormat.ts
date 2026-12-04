const ZONE = 'Asia/Jerusalem';

function part(parts: Intl.DateTimeFormatPart[], type: Intl.DateTimeFormatPartTypes): string {
  return parts.find((p) => p.type === type)?.value ?? '';
}

export function dayMonth(value: string, locale: string): string {
  const parts = new Intl.DateTimeFormat(locale, { timeZone: ZONE, day: 'numeric', month: 'numeric' }).formatToParts(new Date(value));
  return `${part(parts, 'day')}.${part(parts, 'month')}`;
}

export function dayLabel(value: string, locale: string, weekday: 'long' | 'short'): string {
  const parts = new Intl.DateTimeFormat(locale, { timeZone: ZONE, weekday }).formatToParts(new Date(value));
  return `${part(parts, 'weekday')} ${dayMonth(value, locale)}`;
}

export function timeLabel(value: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { timeZone: ZONE, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(value));
}

export function hoursUntil(value: string, now: Date): number {
  return Math.max(0, (new Date(value).getTime() - now.getTime()) / 3_600_000);
}

export function initials(name: string): string {
  return name.trim().split(/\s+/).slice(0, 2).map((word) => [...word][0] ?? '').join('').toUpperCase();
}
