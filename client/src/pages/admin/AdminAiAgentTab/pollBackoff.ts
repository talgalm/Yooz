export const MAX_RETRY_MS = 60_000;

export function retryDelay(failures: number, baseMs: number, maxMs = MAX_RETRY_MS): number {
  return Math.min(maxMs, baseMs * 2 ** Math.max(0, failures - 1));
}

export function worthRetrying(err: unknown): boolean {
  const status = err && typeof err === 'object' ? (err as { status?: unknown }).status : undefined;
  return typeof status !== 'number' || status >= 500 || status === 408 || status === 429;
}
