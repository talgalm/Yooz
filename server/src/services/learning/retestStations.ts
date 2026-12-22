import { STATION_FORMATS } from '../aiAgent/stationFormats';
import type { ScoredItem } from './gaps';
import type { RetestKind, RetestStation } from './types';

export const ITEM_LIST: Partial<Record<RetestKind, string>> = { trivia: 'questions', ballGame: 'questions', trueFalse: 'statements', order: 'rounds' };
const ITEM_TEXT: Record<RetestKind, string> = { trivia: 'text', ballGame: 'text', trueFalse: 'text', order: 'title', riddle: 'clue' };

type StationLike = Pick<RetestStation, 'kind' | 'content'>;
type RetestLike = { questions?: unknown[]; statements?: unknown[]; stations?: RetestStation[] } | null | undefined;

export function retestStationsOf(retest: RetestLike): RetestStation[] {
  if (retest?.stations?.length) return retest.stations;
  const legacy: RetestStation[] = [];
  if (retest?.questions?.length) legacy.push({ kind: 'trivia', title: '', content: { questions: retest.questions } });
  if (retest?.statements?.length) legacy.push({ kind: 'trueFalse', title: '', content: { statements: retest.statements } });
  return legacy;
}

export function retestItemsOf(station: StationLike): Record<string, unknown>[] {
  const key = ITEM_LIST[station.kind];
  if (!key) return [station.content];
  const items = station.content[key];
  return Array.isArray(items) ? items.filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === 'object') : [];
}

export function stationItemTexts(station: StationLike): string[] {
  return retestItemsOf(station).map((item) => String(item[ITEM_TEXT[station.kind]] ?? '').trim()).filter(Boolean);
}

export function retestDocsOf(retest: (RetestLike & { stationIds?: string[] }) | null | undefined, gameIds: string[]): Map<string, ScoredItem> {
  const games = [...gameIds];
  const stations = [...(retest?.stationIds ?? [])];
  const docs = new Map<string, ScoredItem>();
  for (const station of retestStationsOf(retest)) {
    const docId = STATION_FORMATS[station.kind].docType === 'game' ? games.shift() : stations.shift();
    if (!docId) continue;
    const items = retestItemsOf(station);
    docs.set(docId, {
      kind: station.kind,
      topics: items.map((item) => (typeof item.topic === 'string' ? item.topic : undefined)),
      texts: items.map((item) => String(item[ITEM_TEXT[station.kind]] ?? '').trim()),
    });
  }
  return docs;
}

export function retestItemCount(retest: RetestLike): number {
  return retestStationsOf(retest).reduce((sum, station) => sum + retestItemsOf(station).length, 0);
}

export function itemsPerStation(kind: RetestKind, wanted: number): number {
  const { min, max } = STATION_FORMATS[kind].items;
  return Math.min(max, Math.max(min, wanted));
}

export function retestStationSettings(station: StationLike): Record<string, unknown> {
  const settings = STATION_FORMATS[station.kind].toSettings(station.content);
  const key = ITEM_LIST[station.kind];
  const list = key ? settings[key] : null;
  if (!key || !Array.isArray(list)) return settings;
  const topics = retestItemsOf(station).map((item) => item.topic);
  return { ...settings, [key]: list.map((item, index) => ({ ...(item as Record<string, unknown>), topic: topics[index] })) };
}
