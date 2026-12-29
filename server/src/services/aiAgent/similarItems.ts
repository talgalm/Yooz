import type { DraftStation, StationKind } from './types';

const MIN_SHARED = 0.5;
const HEBREW_PREFIX = /^[והבלמשכ]{1,2}(?=[א-ת]{3})/u;

const ITEM_TEXTS: Partial<Record<StationKind, { list: string; textOf: (item: Record<string, unknown>) => unknown[] }>> = {
  trivia: { list: 'questions', textOf: ({ text, answers, correctIndex }) => [text, Array.isArray(answers) ? answers[Number(correctIndex)] : ''] },
  trueFalse: { list: 'statements', textOf: ({ text }) => [text] },
  ballGame: { list: 'questions', textOf: ({ text, correct }) => [text, correct] },
  enteringText: { list: 'fields', textOf: ({ statement, rightAnswer }) => [statement, rightAnswer] },
};

interface PlacedItem {
  place: string;
  words: Set<string>;
}

function wordsOf(text: string): Set<string> {
  const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
  return new Set(words.filter((word) => word.length > 2 || /\d/.test(word)).map((word) => (word.length > 4 ? word.replace(HEBREW_PREFIX, '') : word)));
}

function sharedPart(a: Set<string>, b: Set<string>): number {
  const smaller = Math.min(a.size, b.size);
  return smaller === 0 ? 0 : [...a].filter((word) => b.has(word)).length / smaller;
}

function placedItems(station: DraftStation, position: number): PlacedItem[] {
  const format = ITEM_TEXTS[station.kind];
  const items = format ? station.content[format.list] : null;
  if (!format || !Array.isArray(items)) return [];
  return items.map((item: Record<string, unknown>, i) => ({ place: `${position + 1}.${i + 1}`, words: wordsOf(format.textOf(item ?? {}).map((text) => String(text ?? '')).join(' ')) }));
}

export function similarItems(stations: DraftStation[], positions: number[]): [string, string][] {
  const items = positions.flatMap((position) => placedItems(stations[position], position));
  return items.flatMap((item, i) => items.slice(i + 1).filter((other) => sharedPart(item.words, other.words) >= MIN_SHARED).map((other): [string, string] => [item.place, other.place]));
}
