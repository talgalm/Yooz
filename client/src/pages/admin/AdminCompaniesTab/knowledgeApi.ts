import { adminApiFetch } from '../../../utils/adminApi';
import { authHeaders, triggerBlobDownload } from '../../../hooks/useAnalytics';
import type { LearningStatus } from '../../../utils/learning';

export type TopicStatus = 'strong' | 'ok' | 'weak';
export type KnowledgeSource = 'test' | 'retest' | 'refresh' | 'weekly' | 'activity' | 'external';

export interface ProfileSummary {
  level: number | null;
  strong: number;
  topics: number;
  weak: string[];
  forgetting: string[];
  stale: string[];
  lastSeen: string | null;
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

export type AttentionReason = 'failed_again' | 'no_response' | 'error' | 'awaiting_approval' | 'weak' | 'forgetting' | 'stale';

export interface CompanyWorkerRow {
  id: string;
  name: string;
  email?: string;
  registered: boolean;
  summary: ProfileSummary;
  forgetting: { topic: string; best: number; latest: number }[];
  stale: { topic: string; days: number }[];
  open: { status: LearningStatus; testName: string; kind: string; round: number } | null;
  attention: AttentionReason[];
}

export interface CompanyTestRow {
  id: string;
  name: string;
  refresh: boolean;
  counters: { tested: number; failedFirst: number; passedAfter: number; needsAttention: number; inProgress: number; refreshes?: number; refreshPassed?: number };
}

export interface CompanyKnowledgeData {
  totals: { workers: number; tested: number; needsAttention: number; topics: number; openProcesses: number; results: number };
  topics: TopicSnapshot[];
  workers: CompanyWorkerRow[];
  tests: CompanyTestRow[];
}

export interface TopicProfile {
  topic: string;
  level: number;
  status: TopicStatus;
  attempts: number;
  lastSeen: string;
  lastPercent: number;
  best: number;
  trend: number | null;
  forgetting: boolean;
  stale: boolean;
  history: { at: string; percent: number; correct: number; total: number; source: KnowledgeSource; activityId?: string }[];
}

export type KnowledgeEventKind = 'test_passed' | 'test_failed' | 'lesson_read' | 'retest_passed' | 'retest_failed' | 'no_response' | 'refresh_passed' | 'refresh_failed' | 'weekly_done';

export interface KnowledgeEvent {
  at: string;
  kind: KnowledgeEventKind;
  title: string;
  score?: number;
  round?: number;
  topics?: { topic: string; percent: number }[];
}

export interface WorkerKnowledgeData {
  worker: { id: string; name: string; email?: string; phone?: string; registeredAt?: string; lastLoginAt?: string };
  summary: ProfileSummary;
  topics: TopicProfile[];
  events: KnowledgeEvent[];
  activityNames: Record<string, string>;
}

export const fetchCompanyKnowledge = (companyId: string, days = 0) =>
  adminApiFetch<CompanyKnowledgeData>(`/api/admin/company-knowledge/${companyId}${days ? `?days=${days}` : ''}`);

export async function downloadKnowledgeExcel(companyId: string, days: number): Promise<void> {
  const res = await fetch(`/api/admin/company-knowledge/${companyId}/export${days ? `?days=${days}` : ''}`, { headers: authHeaders() });
  await triggerBlobDownload(res, 'knowledge.xlsx');
}

export const fetchWorkerKnowledge = (companyId: string, workerId: string) =>
  adminApiFetch<WorkerKnowledgeData>(`/api/admin/company-knowledge/${companyId}/workers/${workerId}`);
