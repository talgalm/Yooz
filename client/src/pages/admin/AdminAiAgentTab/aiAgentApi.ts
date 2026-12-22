import { adminApiFetch } from '../../../utils/adminApi';
import type { LearningSettings } from '../../../utils/learning';
import type { WeeklyDeadline } from '../AdminCompaniesTab/weeklyDeadlineApi';

export const GENERAL_BANK = 'general';
export const STATION_KINDS = ['trivia', 'trueFalse', 'order', 'ballGame', 'text', 'riddle', 'enteringText', 'feedback', 'photoTask'] as const;
export type StationKind = typeof STATION_KINDS[number];
export type WebSearchLevel = 'off' | 'gaps' | 'allowed';
export type RequestMode = 'topic' | 'gaps' | 'manual';
export type RequestStatus = 'pending' | 'searching' | 'awaiting_plan' | 'writing' | 'checking' | 'ready' | 'saved' | 'stopped' | 'failed';
export const RUNNING_STATUSES: RequestStatus[] = ['pending', 'searching', 'writing', 'checking'];

export interface CompanyDepartment {
  _id: string;
  name: string;
}

export interface SiteContact {
  name: string;
  email: string;
}

export interface CompanySite {
  _id: string;
  name: string;
  departments: CompanyDepartment[];
  contacts?: SiteContact[];
}

export type WorkerLogin = 'email' | 'phone';
export const EMAIL_LANGUAGES = ['he', 'en'] as const;
export type EmailLanguage = typeof EMAIL_LANGUAGES[number];

export interface Organization {
  _id: string;
  name: string;
  contactEmail?: string;
  customerEmails?: string[];
  webSearchDefault: WebSearchLevel;
  documentCount: number;
  requestCount: number;
  activityCount: number;
  workerCount: number;
  knowledgeAverage: number | null;
  learningOpen: number;
  learningAttention: number;
  logoUrl?: string;
  inviteToken?: string;
  color?: string;
  industry?: string;
  sites?: CompanySite[];
  workerLogin?: WorkerLogin;
  activityTheme?: string;
  learning?: CompanyLearning;
  emailLanguage?: EmailLanguage;
  workerLanguage?: EmailLanguage;
  weeklyDeadline?: WeeklyDeadline;
  createdAt: string;
}

export type CompanyLearningKey = 'channel' | 'rounds' | 'requireApproval' | 'refresh' | 'retestQuestions' | 'daysToComplete' | 'reminderHoursBefore' | 'sendHour' | 'lessonMaxWords' | 'webSearch' | 'retestFormat' | 'lessonMedia';

export interface CompanyLearning extends Partial<Pick<LearningSettings, CompanyLearningKey>> {
  enabled: boolean;
  passMark: number;
  daysUntilRetest: number;
  hoursUntilRetest?: number;
}

export interface OrganizationInput {
  name: string;
  contactEmail?: string;
  customerEmails?: string[];
  webSearchDefault: WebSearchLevel;
  color?: string;
  industry?: string;
  emailLanguage?: EmailLanguage;
  workerLanguage?: EmailLanguage;
}

export interface KnowledgeDocument {
  _id: string;
  title: string;
  kind: 'pdf' | 'docx' | 'pptx' | 'text' | 'url';
  fileName?: string;
  sourceUrl?: string;
  fileUrl?: string;
  wordCount: number;
  chunkCount: number;
  topics: string[];
  status: 'processing' | 'ready' | 'failed';
  error?: string;
  audience?: string;
  hiddenIn?: string[];
  departmentTopics?: DepartmentTopic[];
  parkedTopics?: DepartmentTopic[];
  assignedDepartments?: string[];
  createdAt: string;
}

export interface DepartmentTopic {
  departmentId: string;
  topic: string;
  by: 'ai' | 'manual';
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
  imageUrl?: string;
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
    series?: boolean;
    images?: boolean;
    englishVersion?: boolean;
    fromActivityId?: string;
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
  series?: boolean;
  images?: boolean;
  englishVersion?: boolean;
  fromActivityId?: string;
}

export interface ResultTopic {
  topic: string;
  tested: number;
  weak: number;
  average: number;
}

export interface ResultGaps {
  activityName: string | null;
  participants: number;
  topics: ResultTopic[];
}

export const MAX_ACTIVITIES = 3;
export const MAX_SERIES_PARTS = 6;
export const ILLUSTRATED_KINDS: StationKind[] = ['text', 'trivia'];

export const fetchOrganizations = () =>
  adminApiFetch<{ organizations: Organization[]; generalDocumentCount: number; generalRequestCount: number }>('/api/admin/organizations');

export const createOrganization = (body: OrganizationInput) =>
  adminApiFetch<{ organization: Organization }>('/api/admin/organizations', { method: 'POST', body: JSON.stringify(body) });

export const updateOrganization = (id: string, body: OrganizationInput) =>
  adminApiFetch<{ organization: Organization }>(`/api/admin/organizations/${encodeURIComponent(id)}`, { method: 'PUT', body: JSON.stringify(body) });

export const deleteOrganization = (id: string) =>
  adminApiFetch<{ ok: true }>(`/api/admin/organizations/${encodeURIComponent(id)}`, { method: 'DELETE' });

export interface OrganizationActivity {
  _id: string;
  name: string;
  code: string;
  status: 'preview' | 'live';
  createdAt: string;
  audience?: string;
  learning: boolean;
  fromAgent: boolean;
  players: number;
}

export const fetchOrganizationActivities = (id: string, audience?: string) =>
  adminApiFetch<{ activities: OrganizationActivity[] }>(`/api/admin/organizations/${encodeURIComponent(id)}/activities${audience ? `?audience=${encodeURIComponent(audience)}` : ''}`);

export const setOrganizationLogo = (id: string, logoUrl: string) =>
  adminApiFetch<{ logoUrl: string | null }>(`/api/admin/organizations/${encodeURIComponent(id)}/logo`, { method: 'PUT', body: JSON.stringify({ logoUrl }) });

export interface OrganizationWorker {
  _id: string;
  name: string;
  username: string | null;
  email: string | null;
  phone: string | null;
  siteId: string | null;
  departmentId: string | null;
  importedAt?: string;
  registeredAt?: string;
  lastLoginAt?: string;
  disabledAt?: string | null;
  status: string | null;
}

export const fetchOrganizationWorkers = (id: string) =>
  adminApiFetch<{ workers: OrganizationWorker[] }>(`/api/admin/organizations/${encodeURIComponent(id)}/workers`);


export const resetOrganizationInvite = (id: string) =>
  adminApiFetch<{ inviteToken: string }>(`/api/admin/organizations/${encodeURIComponent(id)}/invite`, { method: 'POST' });

export const fetchDocuments = (bank: string) =>
  adminApiFetch<{ documents: KnowledgeDocument[]; assigning?: boolean }>(`/api/admin/knowledge/documents?bank=${encodeURIComponent(bank)}`);

export const addFileDocument = (body: { bank: string; audience?: string; fileUrl: string; fileName: string; title?: string }) =>
  adminApiFetch<{ document: KnowledgeDocument }>('/api/admin/knowledge/documents/file', { method: 'POST', body: JSON.stringify(body) });

export const addLinkDocument = (body: { bank: string; audience?: string; url: string; title?: string }) =>
  adminApiFetch<{ document: KnowledgeDocument }>('/api/admin/knowledge/documents/link', { method: 'POST', body: JSON.stringify(body) });

export const addTextDocument = (body: { bank: string; audience?: string; title?: string; text: string }) =>
  adminApiFetch<{ document: KnowledgeDocument }>('/api/admin/knowledge/documents/text', { method: 'POST', body: JSON.stringify(body) });

export const deleteDocument = (id: string, fromAudience?: string) =>
  adminApiFetch<{ ok: true }>(`/api/admin/knowledge/documents/${id}${fromAudience ? `?audience=${encodeURIComponent(fromAudience)}` : ''}`, { method: 'DELETE' });

export const fetchRequests = (bank: string) =>
  adminApiFetch<{ requests: GenerationRequestSummary[] }>(`/api/admin/ai-agent/requests?bank=${encodeURIComponent(bank)}`);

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

export const fetchResultGaps = (bank: string, activityId: string | null, language: 'he' | 'en') =>
  adminApiFetch<{ gaps: ResultGaps; prompt: string }>(`/api/admin/ai-agent/gaps?bank=${encodeURIComponent(bank)}${activityId ? `&activityId=${encodeURIComponent(activityId)}` : ''}&language=${language}`);

export const changeStationImage = (id: string, activity: number, station: number, action: 'remove' | 'regenerate') =>
  adminApiFetch<{ draft: DraftStation }>(`/api/admin/ai-agent/requests/${id}/stations/${activity}/${station}/image`, { method: 'POST', body: JSON.stringify({ action }) });

export const scheduleSeries = (organizationId: string, activityIds: string[], audience?: string) =>
  adminApiFetch<{ slots: string[] }>(`/api/admin/weekly/${encodeURIComponent(organizationId)}/series`, { method: 'POST', body: JSON.stringify({ activityIds, ...(audience && { audience }) }) });
