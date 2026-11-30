import type { texts } from './AdminAiAgentTab.i18n';
import type { DraftStation, RequestStatus, StationKind } from './aiAgentApi';
import { ITEM_FIELD } from './stationItems';

type Texts = typeof texts.he;

export const KIND_TONE: Record<StationKind, { ink: string; bg: string }> = {
  text: { ink: '#55617a', bg: '#eef1f5' },
  trivia: { ink: '#d9691f', bg: '#fdf0e4' },
  trueFalse: { ink: '#8e3fc7', bg: '#f4eafb' },
  order: { ink: '#2475c4', bg: '#e6f0fb' },
  ballGame: { ink: '#8a5a24', bg: '#f6eee3' },
  riddle: { ink: '#c2338a', bg: '#fbe8f3' },
  enteringText: { ink: '#0e8a8a', bg: '#e3f5f5' },
  feedback: { ink: '#6b6580', bg: '#f1eff6' },
  photoTask: { ink: '#2b8fb3', bg: '#e4f3f9' },
};

export const SOURCELESS_KINDS: StationKind[] = ['feedback', 'photoTask'];

export function kindLabel(t: Texts, kind: StationKind): string {
  return t[`kind_${kind}` as keyof Texts] ?? kind;
}

export function stationSummary(t: Texts, station: Pick<DraftStation, 'kind' | 'content'>): string {
  const template = t[`summary_${station.kind}` as keyof Texts] ?? '';
  const field = ITEM_FIELD[station.kind];
  const items = field ? station.content[field] : undefined;
  return template.replace('{n}', String(Array.isArray(items) ? items.length : 0));
}

export function statusTone(status: RequestStatus): 'amber' | 'red' | 'grey' {
  if (status === 'ready' || status === 'awaiting_plan') return 'amber';
  if (status === 'failed') return 'red';
  return 'grey';
}

export function buildDuration(startedAt?: string, finishedAt?: string): string | null {
  if (!startedAt || !finishedAt) return null;
  const seconds = Math.max(0, Math.round((Date.parse(finishedAt) - Date.parse(startedAt)) / 1000));
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function statusLabel(t: Texts, status: RequestStatus): string {
  return t[`status_${status}` as keyof Texts] ?? status;
}
