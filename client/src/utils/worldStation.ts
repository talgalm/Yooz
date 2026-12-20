import { clampToRange } from './arStation';

export interface WorldStationSettings {
  title: string;
  instructions: string;
  documentLabel: string;
  sign: string;
  finishTitle: string;
  finishText: string;
  finishImageUrl: string;
  findPoints: number;
  walkMeters: number;
  skipAfterSeconds: number;
}

export const WORLD_FIND_POINTS = { min: 0, max: 1000, fallback: 50 };
export const WORLD_WALK_METERS = { min: 3, max: 20, fallback: 6 };
export const WORLD_SKIP_SECONDS = { min: 10, max: 600, fallback: 90 };
export const WORLD_LABEL_MAX_CHARS = 24;

function asText(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

export function emptyWorldSettings(): WorldStationSettings {
  return {
    title: '',
    instructions: '',
    documentLabel: '',
    sign: '',
    finishTitle: '',
    finishText: '',
    finishImageUrl: '',
    findPoints: WORLD_FIND_POINTS.fallback,
    walkMeters: WORLD_WALK_METERS.fallback,
    skipAfterSeconds: WORLD_SKIP_SECONDS.fallback,
  };
}

export function worldSettingsFrom(raw: unknown): WorldStationSettings {
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    title: asText(source.title),
    instructions: asText(source.instructions),
    sign: asText(source.sign).slice(0, WORLD_LABEL_MAX_CHARS),
    documentLabel: asText(source.documentLabel).slice(0, WORLD_LABEL_MAX_CHARS),
    finishTitle: asText(source.finishTitle),
    finishText: asText(source.finishText),
    finishImageUrl: asText(source.finishImageUrl),
    findPoints: clampToRange(source.findPoints, WORLD_FIND_POINTS),
    walkMeters: clampToRange(source.walkMeters, WORLD_WALK_METERS),
    skipAfterSeconds: clampToRange(source.skipAfterSeconds, WORLD_SKIP_SECONDS),
  };
}

export function worldSettingsToSave(settings: WorldStationSettings): WorldStationSettings {
  const parsed = worldSettingsFrom(settings);
  return {
    ...parsed,
    title: parsed.title.trim(),
    instructions: parsed.instructions.trim(),
    sign: parsed.sign.trim(),
    documentLabel: parsed.documentLabel.trim(),
    finishTitle: parsed.finishTitle.trim(),
    finishText: parsed.finishText.trim(),
    finishImageUrl: parsed.finishImageUrl.trim(),
  };
}

export function worldScore(found: boolean, settings: Pick<WorldStationSettings, 'findPoints'>): { score: number; maxPossibleScore: number } {
  return { score: found ? settings.findPoints : 0, maxPossibleScore: settings.findPoints };
}
