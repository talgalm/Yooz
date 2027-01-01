import type { HuntProgress, RiddleOutcome } from './arGame';

export interface ArAttempt {
  status: 'running' | 'left';
  progress: HuntProgress | null;
}

const isStatus = (value: unknown): value is ArAttempt['status'] => value === 'running' || value === 'left';
const RIDDLE_OUTCOMES: RiddleOutcome[] = ['open', 'right', 'wrong'];

function parseProgress(value: unknown): HuntProgress | null {
  const { collected, elapsedSeconds, riddle } = (value ?? {}) as Partial<HuntProgress>;
  if (typeof collected !== 'number' || !Number.isInteger(collected) || collected <= 0) return null;
  if (typeof elapsedSeconds !== 'number' || !(elapsedSeconds >= 0)) return null;
  return { collected, elapsedSeconds, riddle: RIDDLE_OUTCOMES.find((outcome) => outcome === riddle) ?? 'open' };
}

export function parseArAttempt(raw: string | null): ArAttempt | null {
  if (raw === null) return null;
  if (isStatus(raw)) return { status: raw, progress: null };
  try {
    const stored = JSON.parse(raw) as Partial<ArAttempt> | null;
    return stored && isStatus(stored.status) ? { status: stored.status, progress: parseProgress(stored.progress) } : null;
  } catch {
    return null;
  }
}

export function readArAttempt(key: string | undefined): ArAttempt | null {
  if (!key) return null;
  try {
    return parseArAttempt(window.sessionStorage.getItem(key));
  } catch {
    return null;
  }
}

export function writeArAttempt(key: string | undefined, attempt: ArAttempt | null) {
  if (!key) return;
  try {
    if (attempt) window.sessionStorage.setItem(key, JSON.stringify(attempt));
    else window.sessionStorage.removeItem(key);
  } catch {
    return;
  }
}
