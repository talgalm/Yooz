import { useCallback, useEffect, useState } from 'react';
import { adminApiFetch } from '../../../utils/adminApi';
import { authHeaders, triggerBlobDownload } from '../../../hooks/useAnalytics';
import type { LearningSettings, LearningStatus } from '../../../utils/learning';

export interface LearningRow {
  _id: string;
  employee: { name: string; email?: string; phone?: string };
  status: LearningStatus;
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
}

export interface LearningReport {
  settings: LearningSettings | null;
  blockers: string[];
  counters: LearningCounters;
  rows: LearningRow[];
}

export interface TopicScore {
  topic: string;
  correct: number;
  total: number;
  percent: number;
  weak: boolean;
}

export interface LearningProcessDetail {
  _id: string;
  status: LearningStatus;
  firstScore?: number;
  topics: TopicScore[];
  lesson: { title: string; text: string; keyPoints: string[]; sources: { title: string }[] } | null;
  retest: {
    questions: { text: string; answers: string[]; correctIndex: number; explanation: string; topic: string }[];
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

export const approveLearningProcess = (id: string, lesson: { title: string; text: string }) =>
  adminApiFetch<{ process: LearningProcessDetail }>(`/api/admin/learning/processes/${id}/approve`, { method: 'POST', body: JSON.stringify(lesson) });

export const cancelLearningProcess = (id: string) =>
  adminApiFetch<{ process: LearningProcessDetail }>(`/api/admin/learning/processes/${id}/cancel`, { method: 'POST' });

export async function downloadLearningExcel(activityId: string): Promise<void> {
  const res = await fetch(`/api/admin/learning/activities/${activityId}/export`, { headers: authHeaders() });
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
