import type { KnowledgeSource } from '../../models/KnowledgeRecord';

export const STRONG_LEVEL = 80;
export const OK_LEVEL = 60;
export const STALE_DAYS = 90;
export const FORGET_DROP = 25;
const DAY_MS = 24 * 60 * 60 * 1000;

export type TopicStatus = 'strong' | 'ok' | 'weak';

export interface KnowledgePoint {
  topic: string;
  correct: number;
  total: number;
  percent: number;
  at: Date;
  source: KnowledgeSource;
  activityId?: string;
}

export interface TopicProfile {
  topic: string;
  level: number;
  status: TopicStatus;
  attempts: number;
  lastSeen: Date;
  lastPercent: number;
  best: number;
  trend: number | null;
  forgetting: boolean;
  stale: boolean;
  history: { at: Date; percent: number; correct: number; total: number; source: KnowledgeSource; activityId?: string }[];
}

export interface ProfileSummary {
  level: number | null;
  strong: number;
  topics: number;
  weak: string[];
  forgetting: string[];
  stale: string[];
  lastSeen: Date | null;
}

export interface TopicSnapshot {
  topic: string;
  weakWorkers: string[];
  workers: number;
  strong: number;
  ok: number;
  weak: number;
  forgetting: number;
  stale: number;
  average: number;
}

export function statusOf(level: number): TopicStatus {
  if (level >= STRONG_LEVEL) return 'strong';
  if (level >= OK_LEVEL) return 'ok';
  return 'weak';
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export function levelOf(percentsOldestFirst: number[]): number {
  return round1(percentsOldestFirst[percentsOldestFirst.length - 1] ?? 0);
}

export function isForgetting(percentsOldestFirst: number[]): boolean {
  if (percentsOldestFirst.length < 2) return false;
  const latest = percentsOldestFirst[percentsOldestFirst.length - 1];
  const best = Math.max(...percentsOldestFirst.slice(0, -1));
  return best >= STRONG_LEVEL && latest < STRONG_LEVEL && best - latest >= FORGET_DROP;
}

export function topicProfiles(points: KnowledgePoint[], now = new Date()): TopicProfile[] {
  const byTopic = new Map<string, KnowledgePoint[]>();
  for (const point of points) {
    const topic = point.topic.trim();
    if (!topic || point.total <= 0) continue;
    byTopic.set(topic, [...(byTopic.get(topic) ?? []), point]);
  }
  const profiles: TopicProfile[] = [];
  for (const [topic, list] of byTopic) {
    const sorted = [...list].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime());
    const percents = sorted.map((p) => p.percent);
    const latest = sorted[sorted.length - 1];
    const level = levelOf(percents);
    const lastSeen = new Date(latest.at);
    profiles.push({
      topic,
      level,
      status: statusOf(level),
      attempts: sorted.length,
      lastSeen,
      lastPercent: latest.percent,
      best: Math.max(...percents),
      trend: sorted.length > 1 ? round1(latest.percent - sorted[sorted.length - 2].percent) : null,
      forgetting: isForgetting(percents),
      stale: now.getTime() - lastSeen.getTime() > STALE_DAYS * DAY_MS,
      history: sorted.map((p) => ({ at: new Date(p.at), percent: p.percent, correct: p.correct, total: p.total, source: p.source, ...(p.activityId && { activityId: p.activityId }) })),
    });
  }
  const rank = (p: TopicProfile) => (p.status === 'weak' ? 0 : p.forgetting ? 1 : p.stale ? 2 : p.status === 'ok' ? 3 : 4);
  return profiles.sort((a, b) => rank(a) - rank(b) || a.level - b.level || a.topic.localeCompare(b.topic));
}

export function averageLevel(levels: (number | null)[]): number | null {
  const scored = levels.filter((level): level is number => level !== null);
  return scored.length > 0 ? Math.round(scored.reduce((sum, level) => sum + level, 0) / scored.length) : null;
}

export interface TestAnswerRow {
  employeeId: string;
  correct: number;
  total: number;
  at: Date;
}

export interface TestResults {
  average: number | null;
  scored: number;
  passed: number;
}

export function testResults(rows: TestAnswerRow[], passMark: number): TestResults {
  const latest = new Map<string, { at: number; correct: number; total: number }>();
  for (const row of rows) {
    const at = new Date(row.at).getTime();
    const seen = latest.get(row.employeeId);
    if (seen && seen.at > at) continue;
    if (seen && seen.at === at) {
      seen.correct += row.correct;
      seen.total += row.total;
      continue;
    }
    latest.set(row.employeeId, { at, correct: row.correct, total: row.total });
  }
  const scores = [...latest.values()].filter((attempt) => attempt.total > 0).map((attempt) => (attempt.correct / attempt.total) * 100);
  return { average: averageLevel(scores), scored: scores.length, passed: scores.filter((score) => score >= passMark).length };
}

export function summaryOf(profiles: TopicProfile[]): ProfileSummary {
  const lastSeen = profiles.reduce<Date | null>((latest, p) => (!latest || p.lastSeen > latest ? p.lastSeen : latest), null);
  return {
    level: profiles.length ? round1(profiles.reduce((sum, p) => sum + p.level, 0) / profiles.length) : null,
    strong: profiles.filter((p) => p.status === 'strong').length,
    topics: profiles.length,
    weak: profiles.filter((p) => p.status === 'weak').map((p) => p.topic),
    forgetting: profiles.filter((p) => p.forgetting).map((p) => p.topic),
    stale: profiles.filter((p) => p.stale).map((p) => p.topic),
    lastSeen,
  };
}

export function companyTopics(workers: { name: string; profiles: TopicProfile[] }[]): TopicSnapshot[] {
  const byTopic = new Map<string, { name: string; profile: TopicProfile }[]>();
  for (const worker of workers) {
    for (const profile of worker.profiles) byTopic.set(profile.topic, [...(byTopic.get(profile.topic) ?? []), { name: worker.name, profile }]);
  }
  return [...byTopic.entries()]
    .map(([topic, entries]) => ({ topic, entries, list: entries.map((e) => e.profile) }))
    .map(({ topic, entries, list }) => ({
      topic,
      weakWorkers: entries.filter((e) => e.profile.status === 'weak').map((e) => e.name),
      workers: list.length,
      strong: list.filter((p) => p.status === 'strong').length,
      ok: list.filter((p) => p.status === 'ok').length,
      weak: list.filter((p) => p.status === 'weak').length,
      forgetting: list.filter((p) => p.forgetting).length,
      stale: list.filter((p) => p.stale).length,
      average: round1(list.reduce((sum, p) => sum + p.level, 0) / list.length),
    }))
    .sort((a, b) => b.weak / b.workers - a.weak / a.workers || b.forgetting - a.forgetting || a.average - b.average || a.topic.localeCompare(b.topic));
}

export interface QuestionStat {
  text: string;
  topic: string;
  correct: number;
  answered: number;
  percent: number;
}

export interface AnsweredReport {
  employeeId: string;
  activityId: string;
  at: Date;
  answers: { gameId: string; questionIndex: number; text: string; isCorrect: boolean; topic?: string }[];
}

export function questionStats(reports: AnsweredReport[]): QuestionStat[] {
  const latest = new Map<string, AnsweredReport>();
  for (const report of reports) {
    const key = `${report.employeeId}:${report.activityId}`;
    const kept = latest.get(key);
    if (!kept || report.at > kept.at) latest.set(key, report);
  }
  const byQuestion = new Map<string, QuestionStat>();
  for (const report of latest.values()) {
    for (const answer of report.answers) {
      if (!answer.text) continue;
      const key = `${answer.gameId}:${answer.questionIndex}`;
      const stat = byQuestion.get(key) ?? { text: answer.text, topic: answer.topic ?? '', correct: 0, answered: 0, percent: 0 };
      stat.answered += 1;
      if (answer.isCorrect) stat.correct += 1;
      byQuestion.set(key, stat);
    }
  }
  return [...byQuestion.values()]
    .map((stat) => ({ ...stat, percent: round1((stat.correct * 100) / stat.answered) }))
    .sort((a, b) => a.percent - b.percent || b.answered - a.answered || a.text.localeCompare(b.text));
}

export function refreshTopics(candidates: string[], profiles: TopicProfile[], max = 4): string[] {
  const byTopic = new Map(profiles.map((p) => [p.topic, p]));
  const risk = (topic: string): number => {
    const profile = byTopic.get(topic);
    if (!profile) return 2.5;
    if (profile.forgetting) return 4;
    if (profile.stale) return 3;
    if (profile.status === 'weak') return 2;
    if (profile.status === 'ok') return 1;
    return 0;
  };
  const seen = (topic: string) => byTopic.get(topic)?.lastSeen.getTime() ?? 0;
  return [...new Set(candidates.map((t) => t.trim()).filter(Boolean))]
    .sort((a, b) => risk(b) - risk(a) || seen(a) - seen(b))
    .slice(0, max);
}

export function refreshDue(latest: { status: string; kind?: string; closedAt?: Date | null } | undefined, afterDays: number, now = new Date()): boolean {
  if (!latest || !latest.closedAt) return false;
  const passed = ['passed', 'passed_first'].includes(latest.status);
  const retry = latest.kind === 'refresh' && ['error', 'cancelled', 'no_response'].includes(latest.status);
  if (!passed && !retry) return false;
  return now.getTime() - new Date(latest.closedAt).getTime() >= afterDays * DAY_MS;
}

export function nextRoundTopics<T extends { topic: string; percent: number; weak: boolean }>(retestTopics: T[], fallback: T[]): T[] {
  const source = retestTopics.length > 0 ? retestTopics : fallback;
  const weak = source.filter((t) => t.weak);
  if (weak.length > 0) return weak;
  const lowest = [...source].sort((a, b) => a.percent - b.percent)[0];
  return lowest ? [{ ...lowest, weak: true }] : [];
}
