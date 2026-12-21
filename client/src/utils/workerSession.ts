import { currentLang } from './currentLang';
import { HttpError } from './fetchErrors';
import { decodeJwtPayload } from './jwt';
import { newParticipantSessionId } from './participantActivity';

const WORKER_TOKEN_KEY = 'yooz_worker_token';
const WORKER_ACTIVITY_KEY = 'yooz_worker_activity';
const WORKER_SESSION_KEY = 'yooz_worker_session';
const ACCOUNT_AREA = '/my';
const LINK_AREA_RE = /^\/learn\/[A-Za-z0-9_-]+$/;
const RETURN_PATH_RE = /^\/my(?:\/(?:lesson|result)\/[A-Za-z0-9_-]+)?$/;
const PARTICIPANT_SESSION_PREFIXES = ['yooz_session_', 'yooz_start_', 'yooz_game_progress_', 'puzzle_progress_', 'yooz_avatar_chat_', 'yooz_entering_text_'];

interface WorkerSessionMark {
  reportId: string | null;
  employeeId: string | null;
  home: string;
}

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

function tokenClaim(token: string | null | undefined, claim: 'employeeId' | 'reportId'): string | null {
  if (!token) return null;
  try {
    const value = decodeJwtPayload<Record<string, unknown>>(token)[claim];
    return typeof value === 'string' && value ? value : null;
  } catch {
    return null;
  }
}

function readSessionMark(): WorkerSessionMark | null {
  try {
    const raw = localStorage.getItem(WORKER_SESSION_KEY);
    const mark = raw ? JSON.parse(raw) as Partial<WorkerSessionMark> : null;
    if (!mark || typeof mark.home !== 'string') return null;
    return { reportId: mark.reportId ?? null, employeeId: mark.employeeId ?? null, home: mark.home };
  } catch {
    return null;
  }
}

export function markWorkerActivity(activityCode: string, home = ACCOUNT_AREA): void {
  const code = activityCode.trim().toLowerCase();
  try {
    const mark: WorkerSessionMark = { reportId: tokenClaim(localStorage.getItem('yooz_token'), 'reportId'), employeeId: tokenClaim(workerToken(), 'employeeId'), home };
    localStorage.setItem(WORKER_ACTIVITY_KEY, code);
    localStorage.setItem(WORKER_SESSION_KEY, JSON.stringify(mark));
  } catch {
    return;
  }
}

export function workerAreaPath(): string {
  const home = readSessionMark()?.home;
  return home && LINK_AREA_RE.test(home) ? home : ACCOUNT_AREA;
}

export function isWorkerActivity(activityCode: string | undefined): boolean {
  if (!activityCode) return false;
  try {
    if (localStorage.getItem(WORKER_ACTIVITY_KEY) !== activityCode.trim().toLowerCase()) return false;
  } catch {
    return false;
  }
  return workerToken() !== null || workerAreaPath() !== ACCOUNT_AREA;
}

export function belongsToAnotherWorker(participantToken: string): boolean {
  const mark = readSessionMark();
  if (!mark?.employeeId || !mark.reportId || mark.reportId !== tokenClaim(participantToken, 'reportId')) return false;
  return tokenClaim(workerToken(), 'employeeId') !== mark.employeeId;
}

export function forgetWorkerSession(): void {
  forgetWorkerToken();
  for (const store of [localStorage, sessionStorage]) {
    try {
      for (let i = store.length - 1; i >= 0; i -= 1) {
        const key = store.key(i);
        if (key && PARTICIPANT_SESSION_PREFIXES.some((prefix) => key.startsWith(prefix))) store.removeItem(key);
      }
    } catch {
      continue;
    }
  }
  newParticipantSessionId();
  try {
    localStorage.removeItem(WORKER_ACTIVITY_KEY);
    localStorage.removeItem(WORKER_SESSION_KEY);
    localStorage.removeItem('yooz_last_user_id');
  } catch {
    return;
  }
}

export function workerLoginPath(returnTo?: string): string {
  return returnTo && returnTo !== ACCOUNT_AREA && RETURN_PATH_RE.test(returnTo) ? `/my/login?next=${encodeURIComponent(returnTo)}` : '/my/login';
}

export function workerReturnPath(next: string | null): string {
  return next && RETURN_PATH_RE.test(next) ? next : ACCOUNT_AREA;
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
