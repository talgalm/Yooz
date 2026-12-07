import { adminApiFetch } from '../../../utils/adminApi';

export interface ApiKeyRow {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
  createdByEmail: string | null;
  lastUsedAt: string | null;
}

export interface Integration {
  keys: ApiKeyRow[];
  webhookUrl: string;
  hasWebhookSecret: boolean;
  webhookSecret?: string;
}

const base = (companyId: string) => `/api/admin/integrations/${companyId}`;

export const fetchIntegration = (companyId: string) => adminApiFetch<Integration>(base(companyId));

export const createApiKey = (companyId: string, name: string) =>
  adminApiFetch<Integration & { key: string }>(`${base(companyId)}/keys`, { method: 'POST', body: JSON.stringify({ name }) });

export const revokeApiKey = (companyId: string, keyId: string) => adminApiFetch<Integration>(`${base(companyId)}/keys/${keyId}`, { method: 'DELETE' });

export const saveWebhook = (companyId: string, url: string, rotate = false) =>
  adminApiFetch<Integration>(`${base(companyId)}/webhook`, { method: 'PUT', body: JSON.stringify({ url, rotate }) });

export const testWebhook = (companyId: string) =>
  adminApiFetch<{ ok: boolean; status?: number; error?: string }>(`${base(companyId)}/webhook/test`, { method: 'POST', body: '{}' });
