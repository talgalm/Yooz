import { apiFetch } from '../../utils/api';
import { workerFetch } from '../../utils/workerSession';
import type { LearningChannel, LessonMedia } from '../../utils/learning';

export type WorkerStage = 'preparing' | 'lesson' | 'retest' | 'checking' | 'passed' | 'not_passed';

export type WorkerLanguage = 'he' | 'en';

export const WORKER_LANGUAGES: WorkerLanguage[] = ['he', 'en'];

export interface TopicScore {
  topic: string;
  correct: number;
  total: number;
  percent: number;
  weak: boolean;
}

export interface WorkerProcess {
  id: string;
  testName: string;
  stage: WorkerStage;
  kind?: 'remedial' | 'refresh';
  round?: number;
  quizOnly?: boolean;
  firstScore: number;
  passMark: number;
  channel: LearningChannel;
  topics: TopicScore[];
  lesson: { minutes: number; opened: boolean; read: boolean } | null;
  retest: { questionCount: number; opensAt?: string; dueAt?: string };
  score?: number;
  contactEmail?: string;
  theme: { mainColor: string } | null;
}

export interface WorkerHistoryItem {
  id: string;
  testName: string;
  score: number;
  date: string;
}

export interface WorkerWeeklyMap {
  theme: string | null;
  customTheme: { mainColor: string; roadmapImage?: string; roadmapActiveNodeColor?: string; roadmapPathColor?: string } | null;
  stationIds: string[];
}

export interface WorkerWeekly {
  id: string;
  name: string;
  publishedAt: string;
  done: boolean;
  stations: number;
  score?: number;
  map: WorkerWeeklyMap;
  progress?: { done: number; total: number };
  dueAt?: string;
  missed?: boolean;
}

export interface NextWeekly {
  at: string;
  notify: boolean;
  channel?: 'email' | 'sms' | null;
}

export interface WorkerHome {
  name: string;
  language: WorkerLanguage;
  languages?: WorkerLanguage[];
  organization: string | null;
  current: WorkerProcess | null;
  history: WorkerHistoryItem[];
  weekly?: WorkerWeekly[];
  nextWeekly?: NextWeekly | null;
  companyMap?: Omit<WorkerWeeklyMap, 'stationIds'>;
}

export interface PersonalLesson {
  name: string;
  language: 'he' | 'en';
  testName: string;
  organization: string | null;
  stage: WorkerStage | null;
  title: string;
  text: string;
  read: boolean;
  minutes: number;
  keyPoints: string[];
  sources: { title: string; fromDocument: boolean }[];
  media?: LessonMedia[];
  round?: number;
  weakTopics: TopicScore[];
  retest: { opensAt?: string; dueAt?: string };
  theme: { mainColor: string } | null;
}

export const fetchWorkerHome = (token: string) => apiFetch<WorkerHome>(`/api/learning/${encodeURIComponent(token)}`);

export const fetchPersonalLesson = (token: string, processId: string) =>
  apiFetch<PersonalLesson>(`/api/learning/${encodeURIComponent(token)}/lessons/${encodeURIComponent(processId)}`);

export const requestPersonalLink = (email: string) =>
  apiFetch<{ ok: true }>('/api/learning/link', { method: 'POST', body: JSON.stringify({ email }) });

export const startRetest = (token: string, processId: string) =>
  apiFetch<{ token: string; participant: { activityCode: string } }>(
    `/api/learning/${encodeURIComponent(token)}/retests/${encodeURIComponent(processId)}/start`,
    { method: 'POST' },
  );

export interface TopicChange {
  topic: string;
  before: { correct: number; total: number } | null;
  after: { correct: number; total: number; percent: number; weak: boolean };
}

export interface WorkerResult {
  name: string;
  language: 'he' | 'en';
  testName: string;
  kind: 'retest' | 'first' | 'refresh';
  round?: number;
  score: number;
  correct: number;
  total: number;
  passMark: number;
  date: string;
  topics: TopicChange[];
  theme: { mainColor: string } | null;
}

export interface AreaSource {
  basePath: string;
  home: () => Promise<WorkerHome>;
  lesson: (processId: string) => Promise<PersonalLesson>;
  markRead: (processId: string) => Promise<{ read: true }>;
  result: (processId: string) => Promise<WorkerResult>;
  startRetest: (processId: string) => Promise<{ token: string; participant: { activityCode: string } }>;
  startWeekly: (weeklyId: string) => Promise<{ token: string; participant: { activityCode: string } }>;
  setLanguage?: (language: WorkerLanguage) => Promise<{ language: WorkerLanguage }>;
}

export function tokenSource(token: string): AreaSource {
  return {
    basePath: `/learn/${token}`,
    home: () => fetchWorkerHome(token),
    lesson: (processId) => fetchPersonalLesson(token, processId),
    markRead: (processId) => apiFetch<{ read: true }>(`/api/learning/${encodeURIComponent(token)}/lessons/${encodeURIComponent(processId)}/read`, { method: 'POST' }),
    result: (processId) => apiFetch<WorkerResult>(`/api/learning/${encodeURIComponent(token)}/results/${encodeURIComponent(processId)}`),
    startRetest: (processId) => startRetest(token, processId),
    startWeekly: (weeklyId) => apiFetch<{ token: string; participant: { activityCode: string } }>(`/api/learning/${encodeURIComponent(token)}/weekly/${encodeURIComponent(weeklyId)}/start`, { method: 'POST' }),
    setLanguage: (language) => apiFetch<{ language: WorkerLanguage }>(`/api/learning/${encodeURIComponent(token)}/language`, { method: 'PUT', body: JSON.stringify({ language }) }),
  };
}

export const accountSource: AreaSource = {
  basePath: '/my',
  home: () => workerFetch<WorkerHome>('/api/worker/home'),
  lesson: (processId) => workerFetch<PersonalLesson>(`/api/worker/lessons/${encodeURIComponent(processId)}`),
  markRead: (processId) => workerFetch<{ read: true }>(`/api/worker/lessons/${encodeURIComponent(processId)}/read`, { method: 'POST' }),
  result: (processId) => workerFetch<WorkerResult>(`/api/worker/results/${encodeURIComponent(processId)}`),
  startRetest: (processId) => workerFetch<{ token: string; participant: { activityCode: string } }>(`/api/worker/retests/${encodeURIComponent(processId)}/start`, { method: 'POST' }),
  startWeekly: (weeklyId) => workerFetch<{ token: string; participant: { activityCode: string } }>(`/api/worker/weekly/${encodeURIComponent(weeklyId)}/start`, { method: 'POST' }),
  setLanguage: (language) => workerFetch<{ language: WorkerLanguage }>('/api/worker/language', { method: 'PUT', body: JSON.stringify({ language }) }),
};
