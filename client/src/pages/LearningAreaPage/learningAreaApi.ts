import { apiFetch } from '../../utils/api';

export interface PersonalAreaItem {
  id: string;
  testName: string;
  createdAt: string;
  status: string;
  topics: string[];
  lessonTitle: string | null;
  lessonOpened: boolean;
  retest: { available: boolean; dueAt?: string; done: boolean; score?: number; passed?: boolean; expired: boolean };
}

export interface PersonalArea {
  name: string;
  language: 'he' | 'en';
  items: PersonalAreaItem[];
}

export interface PersonalLesson {
  name: string;
  language: 'he' | 'en';
  testName: string;
  topics: string[];
  lesson: { title: string; text: string; keyPoints: string[]; sources: { title: string }[] };
}

export const fetchPersonalArea = (token: string) => apiFetch<PersonalArea>(`/api/learning/${encodeURIComponent(token)}`);

export const fetchPersonalLesson = (token: string, processId: string) =>
  apiFetch<PersonalLesson>(`/api/learning/${encodeURIComponent(token)}/lessons/${encodeURIComponent(processId)}`);

export const startRetest = (token: string, processId: string) =>
  apiFetch<{ token: string; participant: { activityCode: string } }>(
    `/api/learning/${encodeURIComponent(token)}/retests/${encodeURIComponent(processId)}/start`,
    { method: 'POST' },
  );
