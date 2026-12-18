import { useCallback, useEffect, useState } from 'react';
import { adminApiFetch } from '../../../utils/adminApi';
import { authHeaders, triggerBlobDownload } from '../../../hooks/useAnalytics';
import { langHeader } from '../../../utils/currentLang';
import type { LearningSettings, LearningStatus, LessonMedia } from '../../../utils/learning';
import type { ScoreBand } from '../../../components/scoreBands';

export interface LearningRow {
  _id: string;
  employee: { name: string; email?: string; phone?: string };
  status: LearningStatus;
  kind?: 'remedial' | 'refresh';
  round?: number;
  external?: boolean;
  createdAt: string;
  firstScore?: number;
  passMark: number;
  weakTopics: string[];
  lessonSentAt?: string;
  lessonOpenedAt?: string;
  retestScheduledAt?: string;
  retestSentAt?: string;
  retestDueAt?: string;
  retestScore?: number;
  contactNotifiedAt?: string;
  lastError?: string;
  costUsd: number;
}

export interface LearningCounters {
  tested: number;
  failedFirst: number;
  passedAfter: number;
  needsAttention: number;
  inProgress: number;
  refreshes?: number;
  refreshPassed?: number;
}

export interface LearningReport {
  settings: LearningSettings | null;
  blockers: string[];
  counters: LearningCounters;
  rows: LearningRow[];
  histogram: { buckets: ScoreBand[] };
}

export interface TopicScore {
  topic: string;
  correct: number;
  total: number;
  percent: number;
  weak: boolean;
}

export interface RoundRecord {
  round: number;
  topics: TopicScore[];
  lessonTitle?: string;
  lessonReadAt?: string;
  retest: { score?: number; finishedAt?: string; itemCount?: number };
  outcome: 'failed' | 'no_response';
  closedAt: string;
}

export interface RetestStation {
  kind: 'trivia' | 'trueFalse' | 'ballGame' | 'order' | 'riddle';
  title: string;
  content: Record<string, unknown>;
}

export interface LearningProcessDetail {
  _id: string;
  status: LearningStatus;
  kind?: 'remedial' | 'refresh';
  round?: number;
  rounds?: RoundRecord[];
  externalId?: string;
  firstScore?: number;
  topics: TopicScore[];
  lesson: { title: string; text: string; keyPoints: string[]; sources: { title: string }[]; media?: LessonMedia[] } | null;
  retest: {
    questions: { text: string; answers: string[]; correctIndex: number; explanation: string; topic: string }[];
    statements?: { text: string; isTrue: boolean; topic: string }[];
    stations?: RetestStation[];
    score?: number;
    topics?: TopicScore[];
  };
  settings: LearningSettings;
  log: { at: string; step: string; message: string }[];
  lastError?: string;
  costUsd: number;
}

export const fetchLearningReport = (activityId: string) => adminApiFetch<LearningReport>(`/api/admin/learning/activities/${activityId}`);

export const fetchLearningProcess = (id: string) => adminApiFetch<{ process: LearningProcessDetail }>(`/api/admin/learning/processes/${id}`);

export const approveLearningProcess = (id: string, lesson: { title?: string; text?: string; media?: LessonMedia[] }) =>
  adminApiFetch<{ process: LearningProcessDetail }>(`/api/admin/learning/processes/${id}/approve`, { method: 'POST', body: JSON.stringify(lesson) });

export const startLearningRound = (id: string) =>
  adminApiFetch<{ process: LearningProcessDetail }>(`/api/admin/learning/processes/${id}/round`, { method: 'POST' });

export const retryLearningProcess = (id: string) =>
  adminApiFetch<{ process: LearningProcessDetail }>(`/api/admin/learning/processes/${id}/retry`, { method: 'POST' });

export const cancelLearningProcess = (id: string) =>
  adminApiFetch<{ process: LearningProcessDetail }>(`/api/admin/learning/processes/${id}/cancel`, { method: 'POST' });

export async function downloadLearningExcel(activityId: string): Promise<void> {
  const res = await fetch(`/api/admin/learning/activities/${activityId}/export`, { headers: { ...authHeaders(), ...langHeader() } });
  await triggerBlobDownload(res, 'learning.xlsx');
}

export function useLearningReport(activityId: string | null, enabled: boolean) {
  const [report, setReport] = useState<LearningReport | null>(null);
  const [failed, setFailed] = useState(false);

  const reload = useCallback(async () => {
    if (!activityId || !enabled) return;
    try {
      setReport(await fetchLearningReport(activityId));
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [activityId, enabled]);

  useEffect(() => {
    setReport(null);
    void reload();
  }, [reload]);

  return { report, failed, reload };
}
