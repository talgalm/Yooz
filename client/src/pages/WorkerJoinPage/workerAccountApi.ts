import { workerFetch } from '../../utils/workerSession';

export interface InviteInfo {
  organization: { name: string; logoUrl: string | null };
}

export const fetchInvite = (inviteToken: string) => workerFetch<InviteInfo>(`/api/worker/invite/${encodeURIComponent(inviteToken)}`);

export const registerWorker = (body: { inviteToken: string; email: string; password: string; language: string }) =>
  workerFetch<{ token: string }>('/api/worker/register', { method: 'POST', body: JSON.stringify(body) });

export const loginWorker = (body: { email: string; password: string }) =>
  workerFetch<{ token: string; language: 'he' | 'en' }>('/api/worker/login', { method: 'POST', body: JSON.stringify(body) });

export const requestReset = (email: string) =>
  workerFetch<{ ok: true }>('/api/worker/forgot', { method: 'POST', body: JSON.stringify({ email }) });

export const resetPassword = (token: string, password: string) =>
  workerFetch<{ token: string; language: 'he' | 'en' }>('/api/worker/reset', { method: 'POST', body: JSON.stringify({ token, password }) });
