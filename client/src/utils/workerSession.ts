import { currentLang } from './currentLang';
import { HttpError } from './fetchErrors';

const WORKER_TOKEN_KEY = 'yooz_worker_token';
const WORKER_ACTIVITY_KEY = 'yooz_worker_activity';

export function workerToken(): string | null {
  try {
    return localStorage.getItem(WORKER_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function saveWorkerToken(token: string): void {
  try {
    localStorage.setItem(WORKER_TOKEN_KEY, token);
  } catch {
    return;
  }
}

export function forgetWorkerToken(): void {
  try {
    localStorage.removeItem(WORKER_TOKEN_KEY);
  } catch {
    return;
  }
}

export function markWorkerActivity(activityCode: string): void {
  try {
    localStorage.setItem(WORKER_ACTIVITY_KEY, activityCode.trim().toLowerCase());
  } catch {
    return;
  }
}

export function isWorkerActivity(activityCode: string | undefined): boolean {
  if (!activityCode || workerToken() === null) return false;
  try {
    return localStorage.getItem(WORKER_ACTIVITY_KEY) === activityCode.trim().toLowerCase();
  } catch {
    return false;
  }
}

export function workerHeader(): Record<string, string> {
  const token = workerToken();
  return token ? { 'X-Worker-Token': token } : {};
}

export async function workerFetch<T>(url: string, options: RequestInit = {}): Promise<T> {
  const token = workerToken();
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      'X-Yooz-Lang': currentLang(),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
  });
  if (!res.ok) {
    const error = await res.json().catch(() => ({ error: 'Request failed' }));
    if (res.status === 401 && token) forgetWorkerToken();
    throw new HttpError(error.error || 'Request failed', res.status);
  }
  return res.json();
}
