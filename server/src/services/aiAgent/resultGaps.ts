import { Types } from 'mongoose';
import { Activity, KnowledgeRecord, Report } from '../../models';
import { classifyTopics } from '../learning/content';
import { loadGames, testGameRefs } from '../learning/gameLoader';
import { collectAnswers } from '../learning/gaps';
import { OK_LEVEL, STRONG_LEVEL } from '../learning/knowledge';
import type { Language } from './types';

const MAX_REPORTS = 500;
const MAX_CLASSIFIED = 80;
const PROMPT_TOPICS = 5;

export interface ResultTopic {
  topic: string;
  tested: number;
  weak: number;
  average: number;
}

export interface ResultGaps {
  activityName: string | null;
  participants: number;
  topics: ResultTopic[];
}

export interface TopicResultRow {
  who: string;
  topic: string;
  percent: number;
  at: Date;
}

export function summarizeTopicResults(rows: TopicResultRow[]): ResultTopic[] {
  const latest = new Map<string, TopicResultRow>();
  for (const row of rows) {
    const key = `${row.who}|${row.topic}`;
    const seen = latest.get(key);
    if (!seen || new Date(row.at) > new Date(seen.at)) latest.set(key, row);
  }
  const byTopic = new Map<string, number[]>();
  for (const row of latest.values()) byTopic.set(row.topic, [...(byTopic.get(row.topic) ?? []), row.percent]);
  return [...byTopic.entries()]
    .map(([topic, percents]) => ({
      topic,
      tested: percents.length,
      weak: percents.filter((p) => p < OK_LEVEL).length,
      average: Math.round(percents.reduce((sum, p) => sum + p, 0) / percents.length),
    }))
    .sort((a, b) => b.weak / b.tested - a.weak / a.tested || a.average - b.average || a.topic.localeCompare(b.topic));
}

export function promptTopics(topics: ResultTopic[]): ResultTopic[] {
  const weak = topics.filter((t) => t.weak > 0 || t.average < STRONG_LEVEL);
  return (weak.length ? weak : [...topics].sort((a, b) => a.average - b.average)).slice(0, PROMPT_TOPICS);
}

export function gapsPrompt(gaps: ResultGaps, language: Language): string {
  const chosen = promptTopics(gaps.topics);
  if (language === 'en') {
    return [
      `An activity that strengthens the topics the workers got wrong${gaps.activityName ? ` in "${gaps.activityName}"` : ''}:`,
      ...chosen.map((t) => `- ${t.topic}: ${t.weak} of ${t.tested} are weak, average ${t.average}%`),
      'Focus on these topics, open with a short explanation and move from easy to hard.',
    ].join('\n');
  }
  return [
    `פעילות לחיזוק הנושאים שהעובדים טעו בהם${gaps.activityName ? ` ב"${gaps.activityName}"` : ''}:`,
    ...chosen.map((t) => `- ${t.topic}: ${t.weak} מתוך ${t.tested} חלשים, ממוצע ${t.average}%`),
    'להתמקד בנושאים האלה, לפתוח בהסבר קצר ולהתקדם מהקל לקשה.',
  ].join('\n');
}

async function rowsFromReports(activityId: Types.ObjectId, language: Language): Promise<TopicResultRow[]> {
  const activity = await Activity.findById(activityId, { module: 1 }).lean();
  if (!activity) return [];
  const games = await loadGames(testGameRefs(activity));
  const reports = await Report.find({ activityId, completionStatus: 'completed' }, { data: 1, sessionCompletedAt: 1, joinedAt: 1 }).sort({ sessionCompletedAt: -1 }).limit(MAX_REPORTS).lean();
  const perReport = reports.map((report) => ({ report, answers: collectAnswers((report.data as { itemResults?: unknown })?.itemResults, games) }));
  const untagged = [...new Set(perReport.flatMap((r) => r.answers.filter((a) => !a.topic && a.text).map((a) => a.text)))].slice(0, MAX_CLASSIFIED);
  const classified = untagged.length
    ? await classifyTopics(untagged.map((text, i) => ({ key: String(i), text })), language, [], { add: () => undefined })
    : new Map<string, string>();
  const topicOfText = new Map(untagged.map((text, i) => [text, classified.get(String(i)) ?? '']));
  const rows: TopicResultRow[] = [];
  for (const { report, answers } of perReport) {
    const counts = new Map<string, { correct: number; total: number }>();
    for (const answer of answers) {
      const topic = answer.topic || topicOfText.get(answer.text) || '';
      if (!topic) continue;
      const entry = counts.get(topic) ?? { correct: 0, total: 0 };
      entry.total += 1;
      if (answer.isCorrect) entry.correct += 1;
      counts.set(topic, entry);
    }
    for (const [topic, { correct, total }] of counts) {
      rows.push({ who: String(report._id), topic, percent: Math.round((correct * 100) / total), at: new Date(report.sessionCompletedAt ?? report.joinedAt ?? Date.now()) });
    }
  }
  return rows;
}

export async function resultGaps(organizationId: string, activityId: string | null, language: Language): Promise<ResultGaps> {
  const orgId = new Types.ObjectId(organizationId);
  const actId = activityId ? new Types.ObjectId(activityId) : null;
  const activity = actId ? await Activity.findOne({ _id: actId, organizationId: orgId }, { name: 1 }).lean() : null;
  if (actId && !activity) return { activityName: null, participants: 0, topics: [] };
  const records = await KnowledgeRecord.find({ organizationId: orgId, ...(actId && { activityId: actId }) }, { employeeId: 1, topic: 1, percent: 1, at: 1 }).lean();
  let rows: TopicResultRow[] = records.map((r) => ({ who: String(r.employeeId), topic: r.topic, percent: r.percent, at: r.at }));
  if (rows.length === 0 && actId) rows = await rowsFromReports(actId, language);
  return {
    activityName: activity?.name ?? null,
    participants: new Set(rows.map((r) => r.who)).size,
    topics: summarizeTopicResults(rows),
  };
}
