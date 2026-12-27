import type { DraftActivity, DraftStation, Evidence, StationKind } from '../aiAgent/types';

export interface TestPoint {
  text: string;
  answer: string;
}

type Item = Record<string, unknown>;

function itemsOf(value: unknown): Item[] {
  return Array.isArray(value) ? value.filter((item): item is Item => Boolean(item) && typeof item === 'object') : [];
}

const textOf = (value: unknown): string => (typeof value === 'string' ? value.trim() : '');

const POINTS_OF: Partial<Record<StationKind, (content: Item) => TestPoint[]>> = {
  trivia: ({ questions }) => itemsOf(questions).map((q) => ({ text: textOf(q.text), answer: textOf(Array.isArray(q.answers) ? q.answers[Number(q.correctIndex)] : '') })),
  trueFalse: ({ statements }) => itemsOf(statements).map((s) => ({ text: textOf(s.text), answer: '' })),
  order: ({ rounds }) => itemsOf(rounds).map((r) => ({ text: textOf(r.title), answer: '' })),
  ballGame: ({ questions }) => itemsOf(questions).map((q) => ({ text: textOf(q.text), answer: textOf(q.correct) })),
  enteringText: ({ fields }) => itemsOf(fields).map((f) => ({ text: textOf(f.statement), answer: textOf(f.rightAnswer) })),
  riddle: ({ clue, answer }) => [{ text: textOf(clue), answer: textOf(answer) }],
};

function stationPoints(station: DraftStation): TestPoint[] {
  return (POINTS_OF[station.kind]?.(station.content) ?? []).filter((point) => point.text);
}

export function testPointsOf(drafts: DraftActivity[]): TestPoint[] {
  return drafts.flatMap((draft) => draft.stations.flatMap(stationPoints));
}

export function testedPassages(drafts: DraftActivity[], evidence: Evidence[]): Evidence[] {
  const cited = new Set(drafts.flatMap((draft) => draft.stations.flatMap((station) => station.evidenceIds)));
  return evidence.filter((passage) => cited.has(passage.id));
}
