import { adminApiFetch } from '../../../utils/adminApi';

export const GENERAL_BANK = 'general';
export const STATION_KINDS = ['trivia', 'trueFalse', 'order', 'ballGame', 'text', 'riddle', 'enteringText', 'feedback', 'photoTask'] as const;
export type StationKind = typeof STATION_KINDS[number];
export type WebSearchLevel = 'off' | 'gaps' | 'allowed';
export type RequestMode = 'topic' | 'gaps' | 'manual';
export type RequestStatus = 'pending' | 'searching' | 'awaiting_plan' | 'writing' | 'checking' | 'ready' | 'saved' | 'stopped' | 'failed';
export const RUNNING_STATUSES: RequestStatus[] = ['pending', 'searching', 'writing', 'checking'];

export interface Organization {
  _id: string;
  name: string;
  contactEmail?: string;
  webSearchDefault: WebSearchLevel;
  documentCount: number;
}

export interface KnowledgeDocument {
  _id: string;
  title: string;
  kind: 'pdf' | 'docx' | 'pptx' | 'text' | 'url';
  fileName?: string;
  sourceUrl?: string;
  wordCount: number;
  chunkCount: number;
  topics: string[];
  status: 'processing' | 'ready' | 'failed';
  error?: string;
  createdAt: string;
}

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

export interface TopicCoverage {
  topic: string;
  status: 'covered' | 'partly_web' | 'web' | 'missing';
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
}

export interface DraftActivity {
  title: string;
  intro: string;
  outro: string;
  stations: DraftStation[];
}

export interface LogEntry {
  at: string;
  step: string;
  message: string;
  costUsd: number;
}

export interface GenerationRequestSummary {
  _id: string;
  prompt: string;
  mode: RequestMode;
  status: RequestStatus;
  progress: { step: string; current?: number; total?: number };
  costUsd: number;
  actions: number;
  createdAt: string;
  requestedByEmail: string;
  activityIds: string[];
}

export interface GenerationRequest extends GenerationRequestSummary {
  bankKey: string;
  settings: {
    stationCount: number;
    activityCount: number;
    durationMinutes?: number;
    audience?: string;
    language: 'he' | 'en';
    documentIds: string[];
    webSearch: WebSearchLevel;
    approvePlan: boolean;
    manualKinds: StationKind[];
  };
  topics: string[];
  evidence: Evidence[];
  coverage: TopicCoverage[];
  plan: GenerationPlan | null;
  drafts: DraftActivity[];
  log: LogEntry[];
  stopReason?: string;
  error?: string;
  startedAt?: string;
  finishedAt?: string;
}

export interface NewRequest {
  bank: string;
  mode: RequestMode;
  prompt: string;
  stationCount: number;
  activityCount: number;
  durationMinutes?: number;
  audience?: string;
  language: 'he' | 'en';
  documentIds: string[];
  webSearch: WebSearchLevel;
  approvePlan: boolean;
  manualKinds: StationKind[];
}

export const USD_TO_ILS = 3.12;

export function shekels(usd: number): string {
  return (usd * USD_TO_ILS).toFixed(2);
}

export const fetchOrganizations = () =>
  adminApiFetch<{ organizations: Organization[]; generalDocumentCount: number }>('/api/admin/organizations');

export const createOrganization = (body: { name: string; contactEmail?: string; webSearchDefault: WebSearchLevel }) =>
  adminApiFetch<{ organization: Organization }>('/api/admin/organizations', { method: 'POST', body: JSON.stringify(body) });

export const fetchDocuments = (bank: string) =>
  adminApiFetch<{ documents: KnowledgeDocument[] }>(`/api/admin/knowledge/documents?bank=${encodeURIComponent(bank)}`);

export const addFileDocument = (body: { bank: string; fileUrl: string; fileName: string; title?: string }) =>
  adminApiFetch<{ document: KnowledgeDocument }>('/api/admin/knowledge/documents/file', { method: 'POST', body: JSON.stringify(body) });

export const addLinkDocument = (body: { bank: string; url: string; title?: string }) =>
  adminApiFetch<{ document: KnowledgeDocument }>('/api/admin/knowledge/documents/link', { method: 'POST', body: JSON.stringify(body) });

export const addTextDocument = (body: { bank: string; title?: string; text: string }) =>
  adminApiFetch<{ document: KnowledgeDocument }>('/api/admin/knowledge/documents/text', { method: 'POST', body: JSON.stringify(body) });

export const deleteDocument = (id: string) =>
  adminApiFetch<{ ok: true }>(`/api/admin/knowledge/documents/${id}`, { method: 'DELETE' });

export const fetchRequests = () =>
  adminApiFetch<{ requests: GenerationRequestSummary[] }>('/api/admin/ai-agent/requests');

export const fetchRequest = (id: string) =>
  adminApiFetch<{ request: GenerationRequest }>(`/api/admin/ai-agent/requests/${id}`);

export function repeatRequest(request: GenerationRequest, overrides: Partial<NewRequest> = {}): NewRequest {
  const { settings } = request;
  return {
    bank: request.bankKey,
    mode: request.mode,
    prompt: request.prompt,
    stationCount: settings.stationCount,
    activityCount: settings.activityCount,
    ...(settings.durationMinutes && { durationMinutes: settings.durationMinutes }),
    ...(settings.audience && { audience: settings.audience }),
    language: settings.language,
    documentIds: settings.documentIds ?? [],
    webSearch: settings.webSearch,
    approvePlan: settings.approvePlan,
    manualKinds: settings.manualKinds ?? [],
    ...overrides,
  };
}

export const createRequest = (body: NewRequest) =>
  adminApiFetch<{ request: GenerationRequest }>('/api/admin/ai-agent/requests', { method: 'POST', body: JSON.stringify(body) });

export const approvePlan = (id: string, plan: GenerationPlan) =>
  adminApiFetch<{ request: GenerationRequest }>(`/api/admin/ai-agent/requests/${id}/plan`, { method: 'PUT', body: JSON.stringify({ plan }) });

export const regenerateStation = (id: string, activity: number, station: number, instruction: string) =>
  adminApiFetch<{ draft: DraftStation }>(`/api/admin/ai-agent/requests/${id}/stations/${activity}/${station}/regenerate`, {
    method: 'POST',
    body: JSON.stringify({ instruction }),
  });

export const fetchActivityCode = async (id: string) =>
  (await adminApiFetch<{ activity: { code: string } }>(`/api/admin/activities/${id}`)).activity.code;

export const saveRequest = (id: string, drafts: DraftActivity[]) =>
  adminApiFetch<{ activityIds: string[] }>(`/api/admin/ai-agent/requests/${id}/save`, { method: 'POST', body: JSON.stringify({ drafts }) });
