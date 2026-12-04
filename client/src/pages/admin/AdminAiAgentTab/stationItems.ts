import type { DraftStation, StationKind } from './aiAgentApi';
import { collectText } from './sourceHighlight';

export type Item = Record<string, unknown>;

export const ITEM_FIELD: Partial<Record<StationKind, string>> = {
  trivia: 'questions',
  ballGame: 'questions',
  trueFalse: 'statements',
  order: 'rounds',
  enteringText: 'fields',
  feedback: 'items',
  photoTask: 'missions',
};

export const PAGED_KINDS: StationKind[] = ['trivia', 'ballGame'];

export function asItems(value: unknown): Item[] {
  return Array.isArray(value) ? value.filter((v): v is Item => Boolean(v) && typeof v === 'object' && !Array.isArray(v)) : [];
}

export function asStrings(value: unknown): string[] {
  return Array.isArray(value) ? value.map((v) => String(v ?? '')) : [];
}

export function asText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function stationItems(station: Pick<DraftStation, 'kind' | 'content'>): Item[] {
  const field = ITEM_FIELD[station.kind];
  return field ? asItems(station.content[field]) : [];
}

export function itemSourceIds(station: Pick<DraftStation, 'kind' | 'content' | 'evidenceIds'>, index: number): string[] {
  const item = stationItems(station)[index];
  const own = asStrings(item ? item.sourceIds : station.content.sourceIds);
  return own.length > 0 ? own : station.evidenceIds;
}

export function itemReference(station: Pick<DraftStation, 'kind' | 'content' | 'title'>, index: number): string {
  const item = stationItems(station)[index];
  return `${station.title} ${collectText(item ?? station.content)}`;
}
