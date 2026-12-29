import type { SuspectGender } from '../../../utils/evidenceBoard';
import { newItemUid } from './groupRoutes';
import type { SavedEvidenceBoard } from './types';

export const EVIDENCE_PAGES_MAX = 4;
export const EVIDENCE_SUSPECTS_MAX = 12;

export interface SuspectDraft {
  id: string;
  name: string;
  role: string;
  image: string;
  gender: SuspectGender;
}

export interface PageDraft {
  id: string;
  title: string;
}

export interface EvidenceDraft {
  id: string;
  title: string;
  text: string;
  image: string;
  source: string;
  itemUid?: string;
  page: string;
  suspects: string[];
}

export interface BoardDraft {
  enabled: boolean;
  suspects: SuspectDraft[];
  pages: PageDraft[];
  evidence: EvidenceDraft[];
}

export type MissingPart = 'title' | 'station' | 'place';

interface Keyed {
  uid?: string;
}

export const EMPTY_BOARD: BoardDraft = { enabled: false, suspects: [], pages: [], evidence: [] };

export function newSuspect(): SuspectDraft {
  return { id: newItemUid(), name: '', role: '', image: '', gender: 'male' };
}

export function newPage(): PageDraft {
  return { id: newItemUid(), title: '' };
}

export function newEvidence(): EvidenceDraft {
  return { id: newItemUid(), title: '', text: '', image: '', source: '', page: '', suspects: [] };
}

export function boardDraftFrom(saved: SavedEvidenceBoard | undefined, items: Keyed[]): BoardDraft {
  if (!saved) return EMPTY_BOARD;
  return {
    enabled: saved.enabled === true,
    suspects: (saved.suspects ?? []).map((s) => ({ id: s.id, name: s.name, role: s.role ?? '', image: s.image ?? '', gender: s.gender })),
    pages: (saved.pages ?? []).map((p) => ({ id: p.id, title: p.title })),
    evidence: (saved.evidence ?? []).map((e) => ({
      id: e.id,
      title: e.title,
      text: e.text ?? '',
      image: e.image ?? '',
      source: e.source ?? '',
      itemUid: e.itemIndex === undefined || e.itemIndex === null ? undefined : items[e.itemIndex]?.uid,
      page: e.page ?? '',
      suspects: e.suspects ?? [],
    })),
  };
}

export function stationOf(evidence: EvidenceDraft, items: Keyed[]): number {
  return evidence.itemUid ? items.findIndex((item) => item.uid === evidence.itemUid) : -1;
}

export function boardPayload(board: BoardDraft, items: Keyed[]) {
  const suspects = board.suspects.filter((s) => s.name.trim() || s.image);
  const pages = board.pages.filter((p) => p.title.trim());
  const evidence = board.evidence.filter((e) => e.title.trim() || e.text.trim() || e.image);
  if (suspects.length === 0 && pages.length === 0 && evidence.length === 0) return undefined;
  return {
    enabled: board.enabled,
    suspects,
    pages,
    evidence: evidence.map(({ itemUid: _uid, ...e }, i) => {
      const station = stationOf(evidence[i], items);
      return { ...e, ...(station >= 0 && { itemIndex: station }) };
    }),
  };
}

export function missingParts(evidence: EvidenceDraft, board: BoardDraft, items: Keyed[]): MissingPart[] {
  const onPage = board.pages.some((p) => p.id === evidence.page && p.title.trim());
  const onSuspect = board.suspects.some((s) => s.name.trim() && evidence.suspects.includes(s.id));
  return [
    ...(evidence.title.trim() ? [] : ['title' as const]),
    ...(stationOf(evidence, items) >= 0 ? [] : ['station' as const]),
    ...(onPage || onSuspect ? [] : ['place' as const]),
  ];
}

export function withoutSuspect(board: BoardDraft, id: string): BoardDraft {
  return {
    ...board,
    suspects: board.suspects.filter((s) => s.id !== id),
    evidence: board.evidence.map((e) => (e.suspects.includes(id) ? { ...e, suspects: e.suspects.filter((s) => s !== id) } : e)),
  };
}

export function withoutPage(board: BoardDraft, id: string): BoardDraft {
  return {
    ...board,
    pages: board.pages.filter((p) => p.id !== id),
    evidence: board.evidence.map((e) => (e.page === id ? { ...e, page: '' } : e)),
  };
}

export function moved<T>(list: T[], index: number, by: -1 | 1): T[] {
  const target = index + by;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  [next[index], next[target]] = [next[target], next[index]];
  return next;
}
