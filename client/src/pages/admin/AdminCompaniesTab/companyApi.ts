import { adminApiFetch } from '../../../utils/adminApi';
import { authHeaders, triggerBlobDownload } from '../../../hooks/useAnalytics';
import type { CompanyLearning, CompanySite, KnowledgeDocument, Organization, SiteContact, WorkerLogin } from '../AdminAiAgentTab/aiAgentApi';

const base = (id: string) => `/api/admin/organizations/${encodeURIComponent(id)}`;

export interface SiteDraft {
  _id?: string;
  name: string;
  departments: { _id?: string; name: string }[];
}

export const siteDrafts = (company: Pick<Organization, 'sites'>): SiteDraft[] =>
  (company.sites ?? []).map((site) => ({ _id: site._id, name: site.name, departments: site.departments.map((d) => ({ _id: d._id, name: d.name })) }));

export const saveStructure = (id: string, body: { sites: SiteDraft[] }) =>
  adminApiFetch<{ sites: CompanySite[] }>(`${base(id)}/structure`, { method: 'PUT', body: JSON.stringify(body) });

export const saveSiteContacts = (id: string, siteId: string, contacts: SiteContact[]) =>
  adminApiFetch<{ contacts: SiteContact[] }>(`${base(id)}/sites/${encodeURIComponent(siteId)}/contacts`, { method: 'PUT', body: JSON.stringify({ contacts }) });

export type UnitScheduleState = 'none' | 'active' | 'paused' | 'ended';

export interface GroupSummary {
  _id: string;
  workers: number;
  units: Record<string, { workers: number; documents: number; topics: number; nextAt: string | null; schedule: UnitScheduleState }>;
  documents: number;
  readiness: number | null;
  knowledge: number | null;
  nextAt: string | null;
}

export interface GroupSummaries {
  groups: GroupSummary[];
  unplaced: number;
}

export const fetchGroups = (id: string) => adminApiFetch<GroupSummaries>(`${base(id)}/groups`);

export const saveWorkerLogin = (id: string, workerLogin: WorkerLogin) =>
  adminApiFetch<{ workerLogin: WorkerLogin }>(`${base(id)}/login`, { method: 'PUT', body: JSON.stringify({ workerLogin }) });

export const saveActivityTheme = (id: string, theme: string) =>
  adminApiFetch<{ activityTheme: string }>(`${base(id)}/activity-theme`, { method: 'PUT', body: JSON.stringify({ theme }) });

export const saveCompanyLearning = (id: string, learning: CompanyLearning) =>
  adminApiFetch<{ learning: CompanyLearning; activities: number; processes: number }>(`${base(id)}/learning`, { method: 'PUT', body: JSON.stringify(learning) });

export interface TopicChoice {
  documentId: string;
  topic: string;
}

export const changeDepartmentTopics = (id: string, departmentId: string, changes: { add?: TopicChoice[]; remove?: TopicChoice[] }) =>
  adminApiFetch<{ ok: true; documents: KnowledgeDocument[] }>(`${base(id)}/departments/${encodeURIComponent(departmentId)}/topics`, { method: 'PUT', body: JSON.stringify({ add: changes.add ?? [], remove: changes.remove ?? [] }) });

export const setSiteDocumentUse = (id: string, siteId: string, documentId: string, inUse: boolean) =>
  adminApiFetch<{ ok: true; documents: KnowledgeDocument[] }>(`${base(id)}/sites/${encodeURIComponent(siteId)}/documents/${encodeURIComponent(documentId)}`, { method: 'PUT', body: JSON.stringify({ inUse }) });

export const placeWorker = (id: string, workerId: string, placement: { siteId: string | null; departmentId: string | null }) =>
  adminApiFetch<{ ok: true }>(`${base(id)}/workers/${encodeURIComponent(workerId)}/placement`, { method: 'PUT', body: JSON.stringify(placement) });

export interface NewWorkerInput {
  name: string;
  phone: string;
  email: string;
  language: string;
  siteId: string;
  departmentId?: string;
}

export const addWorker = (id: string, worker: NewWorkerInput) =>
  adminApiFetch<{ worker: { _id: string; name: string } }>(`${base(id)}/workers`, { method: 'POST', body: JSON.stringify(worker) });

const workerUrl = (id: string, workerId: string) => `${base(id)}/workers/${encodeURIComponent(workerId)}`;

export const setWorkerDisabled = (id: string, workerId: string, disabled: boolean) =>
  adminApiFetch<{ disabledAt: string | null }>(`${workerUrl(id, workerId)}/${disabled ? 'disable' : 'enable'}`, { method: 'POST' });

export interface WorkerContactInput {
  name: string;
  email: string;
  phone: string;
}

export const saveWorkerContact = (id: string, workerId: string, contact: WorkerContactInput) =>
  adminApiFetch<{ worker: { _id: string; name: string; email: string | null; phone: string | null; username: string | null } }>(workerUrl(id, workerId), { method: 'PUT', body: JSON.stringify(contact) });

export const deleteWorker = (id: string, workerId: string) =>
  adminApiFetch<{ ok: true }>(workerUrl(id, workerId), { method: 'DELETE' });

export async function downloadWorkerData(id: string, workerId: string): Promise<void> {
  const res = await fetch(`${workerUrl(id, workerId)}/export`, { headers: authHeaders() });
  await triggerBlobDownload(res, `worker-${workerId}.json`);
}

export const errorCodeOf = (err: unknown): string => (err instanceof Error ? err.message : '');

export const errorBodyOf = (err: unknown): Record<string, unknown> => {
  const body = err && typeof err === 'object' ? (err as { body?: unknown }).body : null;
  return body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
};

export type ImportProblem = 'no_name' | 'no_contact' | 'bad_phone' | 'bad_email' | 'duplicate';

export interface ImportRow {
  row: number;
  name: string;
  phone?: string;
  email?: string;
  site: string;
  department: string;
  language?: 'he' | 'en';
  problem?: ImportProblem;
  status: 'new' | 'update' | 'problem';
}

export interface ImportResult {
  rows: ImportRow[];
  counts: { new: number; update: number; problem: number; failed: number };
  createdSites: string[];
  createdDepartments: string[];
  committed: boolean;
}

export async function importWorkers(id: string, file: File, options: { commit: boolean; siteId?: string; departmentId?: string }): Promise<ImportResult> {
  const form = new FormData();
  form.append('file', file);
  form.append('commit', String(options.commit));
  if (options.siteId) form.append('siteId', options.siteId);
  if (options.departmentId) form.append('departmentId', options.departmentId);
  const res = await fetch(`${base(id)}/workers/import`, { method: 'POST', headers: authHeaders(), body: form });
  const body = await res.json().catch(() => ({ error: res.status === 413 ? 'too_large' : 'failed' }));
  if (!res.ok) throw new Error(body.error || 'failed');
  return body as ImportResult;
}

export const MAX_WORKER_FILE_MB = 10;

export interface CompanyReport {
  enabled: boolean;
  recipients: string[];
  frequency: 'daily' | 'weekly' | 'interval';
  dayOfWeek?: number;
  intervalDays?: number;
  scheduleHour: number;
  lastSentAt?: string;
  nextSendAt: string | null;
}

export const fetchCompanyReport = (id: string) => adminApiFetch<{ report: CompanyReport }>(`${base(id)}/report`);

export const saveCompanyReport = (id: string, report: Omit<CompanyReport, 'nextSendAt' | 'lastSentAt'>) =>
  adminApiFetch<{ report: CompanyReport }>(`${base(id)}/report`, { method: 'PUT', body: JSON.stringify(report) });

export const sendCompanyReportNow = (id: string) => adminApiFetch<{ report: CompanyReport }>(`${base(id)}/report/send`, { method: 'POST' });
