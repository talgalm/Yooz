const AWAY_KEY = 'yooz_photo_away';
const LOST_WITHIN_MS = 10 * 60_000;

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function markLeftForPhoto(store: Store | null, stationId: string, now: number): void {
  try {
    store?.setItem(AWAY_KEY, JSON.stringify({ stationId, at: now }));
  } catch {
    return;
  }
}

export function markBackFromPhoto(store: Store | null): void {
  try {
    store?.removeItem(AWAY_KEY);
  } catch {
    return;
  }
}

export function photoLostWhileAway(store: Store | null, stationId: string, now: number): boolean {
  try {
    const away = JSON.parse(store?.getItem(AWAY_KEY) ?? 'null') as { stationId?: string; at?: number } | null;
    return away?.stationId === stationId && typeof away.at === 'number' && now - away.at < LOST_WITHIN_MS;
  } catch {
    return false;
  }
}

export function phoneClosesPageForCamera(userAgent: string): boolean {
  return /Android/i.test(userAgent);
}
