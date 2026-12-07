export type LevelTone = 'strong' | 'ok' | 'weak';

const ZONE = 'Asia/Jerusalem';

export function toneOf(level: number): LevelTone {
  if (level >= 80) return 'strong';
  if (level >= 60) return 'ok';
  return 'weak';
}

export function scoreTone(level: number): 'strong' | 'weak' | 'plain' {
  const tone = toneOf(level);
  return tone === 'ok' ? 'plain' : tone;
}

export function shortList<T>(items: T[], max: number): { shown: T[]; rest: number } {
  return { shown: items.slice(0, max), rest: Math.max(0, items.length - max) };
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/[\s._-]+/).filter(Boolean);
  if (parts.length === 0) return '';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function dayMonth(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { timeZone: ZONE, day: 'numeric', month: 'numeric' }).format(new Date(iso));
}

export function weekday(iso: string, locale: string): string {
  return new Intl.DateTimeFormat(locale, { timeZone: ZONE, weekday: 'long' }).format(new Date(iso));
}

export function percent(value: number): string {
  return `${Math.round(value)}%`;
}

export function untestedOf(workers: number, tested: number): number {
  return Math.max(0, workers - tested);
}
