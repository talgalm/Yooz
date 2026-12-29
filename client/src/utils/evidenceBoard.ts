export const SUSPECTS_PAGE = 'suspects';

export type SuspectGender = 'male' | 'female';

export interface EvidenceSuspect {
  id: string;
  name: string;
  role?: string;
  image?: string;
  gender: SuspectGender;
}

export interface EvidencePage {
  id: string;
  title: string;
}

export interface Evidence {
  id: string;
  title: string;
  text?: string;
  image?: string;
  source?: string;
  itemIndex: number;
  page?: string;
  suspects?: string[];
}

export interface EvidenceBoardData {
  suspects: EvidenceSuspect[];
  pages: EvidencePage[];
  evidence: Evidence[];
}

export interface EvidenceBoardMemory {
  noticed: string[];
  opened: string[];
  cleared: string[];
}

export const EMPTY_BOARD_MEMORY: EvidenceBoardMemory = { noticed: [], opened: [], cleared: [] };

export function restoreBoardMemory(saved: unknown): EvidenceBoardMemory {
  const from = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>;
  const ids = (value: unknown) => (Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : []);
  return { noticed: ids(from.noticed), opened: ids(from.opened), cleared: ids(from.cleared) };
}

export function addIds(known: string[], added: string[]): string[] {
  const missing = added.filter((id) => !known.includes(id));
  return missing.length > 0 ? [...known, ...missing] : known;
}

export function finishedItems(run: { current: number; over: boolean; picked?: Iterable<number> }): number[] {
  const done = run.picked ? [...run.picked] : Array.from({ length: run.current }, (_, index) => index);
  return run.over && !done.includes(run.current) ? [...done, run.current] : done;
}

export function evidenceFrom(board: EvidenceBoardData, itemIndex: number): Evidence[] {
  return board.evidence.filter((evidence) => evidence.itemIndex === itemIndex);
}

export function discoveredEvidence(board: EvidenceBoardData, finishedItems: number[]): Evidence[] {
  return finishedItems.flatMap((index) => evidenceFrom(board, index));
}

export function evidenceOnPage(evidence: Evidence[], pageId: string): Evidence[] {
  return evidence.filter((e) => (pageId === SUSPECTS_PAGE ? !e.page : e.page === pageId));
}

export function evidenceAbout(evidence: Evidence[], suspectId: string): Evidence[] {
  return evidence.filter((e) => e.suspects?.includes(suspectId));
}

export function pageTitleOf(board: EvidenceBoardData | undefined, evidence: Evidence): string | undefined {
  return board?.pages.find((page) => page.id === evidence.page)?.title;
}
