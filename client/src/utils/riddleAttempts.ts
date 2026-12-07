export const RIDDLE_ATTEMPT_LIMIT = 3;

export function riddleAttemptsKey(code: string | undefined, stationId: string, sessionId: string): string | undefined {
  return code ? `yooz_riddle_${code}_${stationId}_${sessionId}` : undefined;
}

export function readRiddleAttempts(storage: Pick<Storage, 'getItem'> | undefined, key: string | undefined): number {
  if (!storage || !key) return 0;
  try {
    const stored = Number(storage.getItem(key));
    return Number.isInteger(stored) && stored > 0 ? stored : 0;
  } catch {
    return 0;
  }
}

export function writeRiddleAttempts(storage: Pick<Storage, 'setItem' | 'removeItem'> | undefined, key: string | undefined, attempts: number): void {
  if (!storage || !key) return;
  try {
    if (attempts > 0) storage.setItem(key, String(attempts));
    else storage.removeItem(key);
  } catch {
    return;
  }
}

export function outOfRiddleAttempts(attempts: number, unlimited: boolean): boolean {
  return !unlimited && attempts >= RIDDLE_ATTEMPT_LIMIT;
}
