import { adminApiFetch } from '../../../utils/adminApi';
import type { CompanyLearning } from '../AdminAiAgentTab/aiAgentApi';
import type { LessonStyle } from '../../../utils/characterLesson';
import type { WeeklyDeadline } from './weeklyDeadlineApi';

export type WeeklySource = 'topic' | 'new_files' | 'gaps' | 'bank' | 'series';
export type WeeklyStatus = 'planned' | 'skipped' | 'building' | 'published' | 'failed';

export interface WeeklyPlan {
  enabled: boolean;
  daysOfWeek: number[];
  hour: number;
  stationCount: number;
  language: 'he' | 'en';
  languages: string[];
  notifyWorkers: boolean;
  learning: CompanyLearning;
  deadline?: WeeklyDeadline | null;
  companyDeadline?: WeeklyDeadline;
  openingLesson?: LessonStyle | null;
  brief?: string;
  weeks: number;
  endsAt?: string | null;
}

export interface WeekPrep {
  status: 'queued' | 'building' | 'ready' | 'failed';
  error: string | null;
  requestId: string | null;
}

export interface UpcomingWeek {
  slot: string;
  publishAt: string | null;
  topic: string;
  skipped: boolean;
  activity?: { id: string; name: string; code: string; stations: number };
  prep?: WeekPrep;
}

export interface ProposedWeek {
  slot: string;
  topic: string;
  source: string;
}

export interface PastWeek {
  id: string;
  slot: string;
  extra: boolean;
  status: WeeklyStatus;
  source: WeeklySource | null;
  topic: string;
  topics: string[];
  documents: string[];
  error: string | null;
  attempts: number;
  retryAt: string | null;
  alerted: boolean;
  requestId: string | null;
  publishedAt: string | null;
  notified: number;
  activity: { id: string; name: string; code: string } | null;
  done: number;
  dueAt?: string | null;
  closed?: boolean;
  missed?: number | null;
  reminded?: number | null;
  reported?: boolean;
}

export interface NextMaterial {
  source: WeeklySource;
  topics: string[];
  documents: string[];
}

export interface WeeklySchedule {
  plan: WeeklyPlan;
  configured: boolean;
  workers: number;
  noWorkers: boolean;
  next: NextMaterial | null;
  upcoming: UpcomingWeek[];
  past: PastWeek[];
}

export interface WeeklyScope {
  companyId: string;
  audience: string;
}

const url = (scope: WeeklyScope, path = '') => `/api/admin/weekly/${encodeURIComponent(scope.companyId)}${path}${scope.audience ? `?audience=${encodeURIComponent(scope.audience)}` : ''}`;

export const fetchSchedule = (scope: WeeklyScope) => adminApiFetch<WeeklySchedule>(url(scope));

export const saveWeeklyPlan = (scope: WeeklyScope, plan: WeeklyPlan) =>
  adminApiFetch<WeeklySchedule>(url(scope, `/plan`), { method: 'PUT', body: JSON.stringify(plan) });

export const planWeek = (scope: WeeklyScope, slot: string, change: { topic: string; skipped: boolean }) =>
  adminApiFetch<WeeklySchedule>(url(scope, `/weeks/${encodeURIComponent(slot)}`), { method: 'PUT', body: JSON.stringify(change) });

export const moveWeekTime = (scope: WeeklyScope, slot: string, time: { day: string; hour: number } | null) =>
  adminApiFetch<WeeklySchedule>(url(scope, `/weeks/${encodeURIComponent(slot)}/time`), { method: 'PUT', body: JSON.stringify(time ?? { reset: true }) });

export const proposeWeekTopics = (scope: WeeklyScope) => adminApiFetch<{ weeks: ProposedWeek[] }>(url(scope, `/topics`));

export const saveWeekTopics = (scope: WeeklyScope, weeks: { slot: string; topic: string }[]) =>
  adminApiFetch<WeeklySchedule & { planned: number }>(url(scope, `/topics`), { method: 'PUT', body: JSON.stringify({ weeks }) });


export const rebuildWeek = (scope: WeeklyScope, slot: string) =>
  adminApiFetch<WeeklySchedule>(url(scope, `/weeks/${encodeURIComponent(slot)}/rebuild`), { method: 'POST', body: '{}' });

export const buildWeekNow = (scope: WeeklyScope) => adminApiFetch<WeeklySchedule>(url(scope, `/build`), { method: 'POST', body: '{}' });

export const retryWeek = (scope: WeeklyScope, weeklyId: string) =>
  adminApiFetch<WeeklySchedule>(url(scope, `/weeks/${encodeURIComponent(weeklyId)}/retry`), { method: 'POST', body: '{}' });
