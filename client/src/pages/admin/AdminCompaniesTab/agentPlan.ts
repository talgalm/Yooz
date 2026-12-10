import type { KnowledgeDocument } from '../AdminAiAgentTab/aiAgentApi';
import type { UpcomingWeek } from './weeklyApi';

export type WeekReason = 'oldest' | 'first' | 'turn' | 'next' | 'manual';

export interface WeekDecision {
  file: string | null;
  reason: WeekReason;
}

export interface ReadFile {
  title: string;
  topics: number;
  weeks: number;
}

export interface AgentPlan {
  files: ReadFile[];
  decisions: Record<string, WeekDecision>;
  topicWeeks: UpcomingWeek[];
  built: { ready: number; total: number; failed: number; working: boolean };
}

type FileDoc = Pick<KnowledgeDocument, 'title' | 'topics' | 'createdAt'>;

const topicsOf = (doc: FileDoc) => (doc.topics.length > 0 ? doc.topics : [doc.title]).map((topic) => topic.trim());

export function agentPlan(docs: FileDoc[], upcoming: UpcomingWeek[]): AgentPlan {
  const oldestFirst = [...docs].sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt));
  const fileOf = (topic: string) => oldestFirst.find((doc) => topicsOf(doc).includes(topic.trim()))?.title ?? null;
  const topicWeeks = upcoming.filter((week) => !week.skipped && week.topic);
  const decisions: Record<string, WeekDecision> = {};
  let previous: string | null = null;
  for (const week of topicWeeks) {
    const file = fileOf(week.topic);
    let reason: WeekReason = 'manual';
    if (file && !previous) reason = oldestFirst.length > 1 && file === oldestFirst[0].title ? 'oldest' : 'first';
    else if (file) reason = file === previous ? 'next' : 'turn';
    decisions[week.slot] = { file, reason };
    if (file) previous = file;
  }
  const preps = upcoming.flatMap((week) => (!week.skipped && week.prep ? [week.prep] : []));
  return {
    files: oldestFirst.map((doc) => ({ title: doc.title, topics: new Set(topicsOf(doc)).size, weeks: topicWeeks.filter((week) => decisions[week.slot]?.file === doc.title).length })),
    decisions,
    topicWeeks,
    built: {
      ready: preps.filter((prep) => prep.status === 'ready').length,
      total: preps.length,
      failed: preps.filter((prep) => prep.status === 'failed').length,
      working: preps.some((prep) => prep.status === 'queued' || prep.status === 'building'),
    },
  };
}
