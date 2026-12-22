import { workerFetch } from '../../utils/workerSession';

import type { LoginKind } from './accessRules';

export interface InviteInfo {
  organization: { name: string; logoUrl: string | null; login?: LoginKind };
  place?: string | null;
}

export const fetchInvite = (inviteToken: string, place: string) => workerFetch<InviteInfo>(`/api/worker/invite/${encodeURIComponent(inviteToken)}${place ? `?place=${encodeURIComponent(place)}` : ''}`);

export interface Registration {
  inviteToken: string;
  login: string;
  password: string;
  language: string;
  name?: string;
  place?: string;
}

export type RegistrationResult = { token: string } | { verify: 'sent' };

export const registerWorker = (body: Registration) =>
  workerFetch<RegistrationResult>('/api/worker/register', { method: 'POST', body: JSON.stringify(body) });

export const verifyWorkerClaim = (body: Registration & { code: string }) =>
  workerFetch<{ token: string }>('/api/worker/register/verify', { method: 'POST', body: JSON.stringify(body) });

export const loginWorker = (body: { login: string; password: string }) =>
  workerFetch<{ token: string; language: 'he' | 'en' }>('/api/worker/login', { method: 'POST', body: JSON.stringify(body) });

export const requestReset = (login: string) =>
  workerFetch<{ ok: true }>('/api/worker/forgot', { method: 'POST', body: JSON.stringify({ login }) });

export const resetPassword = (token: string, password: string) =>
  workerFetch<{ token: string; language: 'he' | 'en' }>('/api/worker/reset', { method: 'POST', body: JSON.stringify({ token, password }) });
