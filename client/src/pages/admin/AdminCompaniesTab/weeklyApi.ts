import { adminApiFetch } from '../../../utils/adminApi';

export type WeeklySource = 'topic' | 'new_files' | 'gaps' | 'bank' | 'series';
export type WeeklyStatus = 'planned' | 'skipped' | 'building' | 'published' | 'failed';

export interface WeeklyPlan {
  enabled: boolean;
  dayOfWeek: number;
  hour: number;
  stationCount: number;
  language: 'he' | 'en';
  notifyWorkers: boolean;
  learning: { enabled: boolean; passMark: number };
}

export interface UpcomingWeek {
  slot: string;
  publishAt: string | null;
  topic: string;
  skipped: boolean;
  activity?: { id: string; name: string };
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
  requestId: string | null;
  publishedAt: string | null;
  notified: number;
  activity: { id: string; name: string; code: string } | null;
  done: number;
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
  next: NextMaterial | null;
  upcoming: UpcomingWeek[];
  past: PastWeek[];
}

const base = (companyId: string) => `/api/admin/weekly/${encodeURIComponent(companyId)}`;

export const fetchSchedule = (companyId: string) => adminApiFetch<WeeklySchedule>(base(companyId));

export const saveWeeklyPlan = (companyId: string, plan: WeeklyPlan) =>
  adminApiFetch<WeeklySchedule>(`${base(companyId)}/plan`, { method: 'PUT', body: JSON.stringify(plan) });

export const planWeek = (companyId: string, slot: string, change: { topic: string; skipped: boolean }) =>
  adminApiFetch<WeeklySchedule>(`${base(companyId)}/weeks/${encodeURIComponent(slot)}`, { method: 'PUT', body: JSON.stringify(change) });

export const moveWeekTime = (companyId: string, slot: string, time: { day: string; hour: number } | null) =>
  adminApiFetch<WeeklySchedule>(`${base(companyId)}/weeks/${encodeURIComponent(slot)}/time`, { method: 'PUT', body: JSON.stringify(time ?? { reset: true }) });

export const planWeekTopics = (companyId: string) =>
  adminApiFetch<WeeklySchedule & { planned: number }>(`${base(companyId)}/topics`, { method: 'POST', body: '{}' });

export const buildWeekNow = (companyId: string) => adminApiFetch<WeeklySchedule>(`${base(companyId)}/build`, { method: 'POST', body: '{}' });

export const retryWeek = (companyId: string, weeklyId: string) =>
  adminApiFetch<WeeklySchedule>(`${base(companyId)}/weeks/${encodeURIComponent(weeklyId)}/retry`, { method: 'POST', body: '{}' });
