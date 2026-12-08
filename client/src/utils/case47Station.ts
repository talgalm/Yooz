import { clampToRange } from './arStation';

export const CASE47_POINTS = { min: 0, max: 1000, fallback: 50 };

export function case47SettingsFrom(raw: Record<string, unknown> = {}) {
  const text = (value: unknown) => typeof value === 'string' ? value.trim() : '';
  return {
    title: text(raw.title),
    instructions: text(raw.instructions),
    finishTitle: text(raw.finishTitle),
    finishText: text(raw.finishText),
    points: clampToRange(raw.points, CASE47_POINTS),
  };
}
