import type { CompanyWorkerRow, QuestionStat, TopicSnapshot } from './knowledgeApi';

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

export type WorkerStatus = 'awaiting_approval' | 'failed_again' | 'no_response' | 'error' | 'retest_sent' | 'learning' | 'untested';

const ATTENTION_FIRST = ['awaiting_approval', 'failed_again', 'no_response', 'error'] as const;

export function workerStatus(worker: Pick<CompanyWorkerRow, 'attention' | 'open' | 'summary'>): WorkerStatus | null {
  const reason = ATTENTION_FIRST.find((r) => worker.attention.includes(r));
  if (reason) return reason;
  if (worker.open) return worker.open.status === 'retest_sent' ? 'retest_sent' : 'learning';
  return worker.summary.level === null ? 'untested' : null;
}

export function percent(value: number): string {
  return `${Math.round(value)}%`;
}

export function hardAndEasy(questions: QuestionStat[], shown: number, minAnswers: number): { hardest: QuestionStat[]; easiest: QuestionStat[] } {
  const solid = questions.filter((q) => q.answered >= minAnswers);
  const pool = (solid.length ? solid : questions).slice().sort((a, b) => a.percent - b.percent || b.answered - a.answered);
  const half = Math.min(shown, Math.ceil(pool.length / 2));
  return { hardest: pool.slice(0, half), easiest: pool.slice(half).reverse().slice(0, shown) };
}

export function weakestTopics(topics: TopicSnapshot[], shown: number): TopicSnapshot[] {
  return topics.filter((t) => t.weak > 0).sort((a, b) => b.weak / b.workers - a.weak / a.workers || a.average - b.average).slice(0, shown);
}
