export type ArAttempt = 'running' | 'left';

export function readArAttempt(key: string | undefined): ArAttempt | null {
  if (!key) return null;
  try {
    const stored = window.sessionStorage.getItem(key);
    return stored === 'running' || stored === 'left' ? stored : null;
  } catch {
    return null;
  }
}

export function writeArAttempt(key: string | undefined, attempt: ArAttempt | null) {
  if (!key) return;
  try {
    if (attempt) window.sessionStorage.setItem(key, attempt);
    else window.sessionStorage.removeItem(key);
  } catch {
    return;
  }
}
