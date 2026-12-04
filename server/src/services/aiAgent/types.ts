import type { WebSearchLevel } from '../../models/Organization';

export const STATION_KINDS = ['trivia', 'trueFalse', 'order', 'ballGame', 'text', 'riddle', 'enteringText', 'feedback', 'photoTask'] as const;
export type StationKind = typeof STATION_KINDS[number];

export const SOURCELESS_KINDS: StationKind[] = ['feedback', 'photoTask'];

export const REQUEST_MODES = ['topic', 'gaps', 'manual'] as const;
export type RequestMode = typeof REQUEST_MODES[number];

export const REQUEST_STATUSES = ['pending', 'searching', 'awaiting_plan', 'writing', 'checking', 'ready', 'saved', 'stopped', 'failed'] as const;
export type RequestStatus = typeof REQUEST_STATUSES[number];
export const RUNNING_STATUSES: RequestStatus[] = ['pending', 'searching', 'writing', 'checking'];

export type Language = 'he' | 'en';

export interface Evidence {
  id: string;
  kind: 'bank' | 'web' | 'url';
  documentId?: string;
  documentTitle?: string;
  page?: number | null;
  heading?: string;
  url?: string;
  title?: string;
  text: string;
}

export type CoverageStatus = 'covered' | 'partly_web' | 'web' | 'missing';

export interface TopicCoverage {
  topic: string;
  status: CoverageStatus;
  evidenceIds: string[];
  note?: string;
}

export interface PlannedStation {
  kind: StationKind;
  title: string;
  teaches: string;
  topic: string;
  evidenceIds: string[];
}

export interface PlannedActivity {
  title: string;
  intro: string;
  outro: string;
  stations: PlannedStation[];
}

export interface GenerationPlan {
  activities: PlannedActivity[];
  notes: string;
}

export interface DraftStation {
  kind: StationKind;
  title: string;
  description: string;
  content: Record<string, unknown>;
  evidenceIds: string[];
  problems: string[];
  attempts: number;
  imageUrl?: string;
}

export interface DraftActivity {
  title: string;
  intro: string;
  outro: string;
  stations: DraftStation[];
}

export interface LogEntry {
  at: Date;
  step: string;
  message: string;
  costUsd: number;
}

export interface RequestSettings {
  stationCount: number;
  activityCount: number;
  durationMinutes?: number;
  audience?: string;
  language: Language;
  documentIds: string[];
  webSearch: WebSearchLevel;
  approvePlan: boolean;
  manualKinds: StationKind[];
  series?: boolean;
  images?: boolean;
  englishVersion?: boolean;
  fromActivityId?: string;
}

export const MAX_ACTIVITIES = 3;
export const MAX_SERIES_PARTS = 6;
export const ILLUSTRATED_KINDS: StationKind[] = ['text', 'trivia'];

export interface Progress {
  step: string;
  current?: number;
  total?: number;
}

export interface RequestAnalysis {
  title: string;
  audience: string;
  learnerLevel: string;
}

export interface AgentLimits {
  maxActions: number;
  maxCostUsd: number;
  maxMinutes: number;
}
