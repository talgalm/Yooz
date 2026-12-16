import { adminApiFetch } from '../../../utils/adminApi';
import { authHeaders } from '../../../hooks/useAnalytics';
import type { CompanyLearning, CompanySite, Organization, WorkerLogin } from '../AdminAiAgentTab/aiAgentApi';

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

export interface GroupSummary {
  _id: string;
  workers: number;
  units: Record<string, { workers: number; documents: number; topics: number; nextAt: string | null }>;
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

export const saveDepartmentTopics = (id: string, departmentId: string, topics: TopicChoice[]) =>
  adminApiFetch<{ ok: true }>(`${base(id)}/departments/${encodeURIComponent(departmentId)}/topics`, { method: 'PUT', body: JSON.stringify({ topics }) });

export const placeWorker = (id: string, workerId: string, placement: { siteId: string | null; departmentId: string | null }) =>
  adminApiFetch<{ ok: true }>(`${base(id)}/workers/${encodeURIComponent(workerId)}/placement`, { method: 'PUT', body: JSON.stringify(placement) });

export type ImportProblem = 'no_name' | 'no_contact' | 'bad_phone' | 'bad_email' | 'duplicate';

export interface ImportRow {
  row: number;
  name: string;
  phone?: string;
  email?: string;
  site: string;
  department: string;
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
  const body = await res.json().catch(() => ({ error: 'failed' }));
  if (!res.ok) throw new Error(body.error || 'failed');
  return body as ImportResult;
}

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
