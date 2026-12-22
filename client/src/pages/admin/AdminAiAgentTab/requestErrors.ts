import type { texts } from './requestErrors.i18n';

type Texts = typeof texts.he;

export function invalidStations(message: string): { activity: number; station: number }[] {
  return [...message.matchAll(/(\d+)\.(\d+):/g)].map((match) => ({ activity: Number(match[1]), station: Number(match[2]) }));
}

export function saveErrorText(t: Texts, err: unknown): string {
  const code = err instanceof Error ? err.message : '';
  if (code === 'not_ready') return t.saveNotReady;
  if (code === 'busy') return t.saveBusy;
  if (code === 'not_found') return t.saveNotFound;
  if (code.startsWith('invalid_stations')) {
    const refs = invalidStations(code);
    const several = refs.some((ref) => ref.activity > 1);
    return t.saveInvalid(refs.map((ref) => (several ? t.activityStationRef(ref.activity, ref.station) : t.stationRef(ref.station))).join(', '));
  }
  return t.saveFailed;
}
