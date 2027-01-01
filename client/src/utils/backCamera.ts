const BUSY_ERRORS = new Set(['NotReadableError', 'TrackStartError', 'AbortError', 'InvalidStateError']);
const BUSY_RETRIES_MS = [300, 700, 1300, 2200];

export function cameraRetryMs(errorName: string, attempt: number, workedBefore: boolean): number | null {
  const mayComeBack = BUSY_ERRORS.has(errorName) || (workedBefore && errorName !== 'NotAllowedError');
  return mayComeBack ? BUSY_RETRIES_MS[attempt] ?? null : null;
}

export function errorNameOf(error: unknown): string {
  return error instanceof Error ? error.name : '';
}

export function releaseCamera(stream: MediaStream | null) {
  stream?.getTracks().forEach((track) => track.stop());
}

export function hasLivePicture(stream: MediaStream | null): boolean {
  return stream?.getVideoTracks().some((track) => track.readyState === 'live') ?? false;
}
