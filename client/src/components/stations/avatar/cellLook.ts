import { gameStyleOf } from '../../../utils/gameStyle';
import type { CustomThemeData } from '../../../pages/StoryModulePage/types';

export const CELLS_IMAGE = '/assets/games/investigation/art/cells.webp';
export const CELLS_COLOR = '#0a0c10';
export const CELLS_INK = '#f1ece2';
export const CELLS_AMBER = '#e7a33e';

export const CELLS_THEME: CustomThemeData = { mainColor: CELLS_COLOR, stationsImage: CELLS_IMAGE };

const SQUARE_WINDOW = 1;
export const CELL_WINDOW = 5 / 6;

export function isCellLook(settings: Record<string, unknown> | undefined): boolean {
  return gameStyleOf(settings) === 'case47';
}

export function characterWindowAspect(settings: Record<string, unknown> | undefined): number {
  return isCellLook(settings) ? CELL_WINDOW : SQUARE_WINDOW;
}

export function isCellStation(item: { type: string; stationType?: string; settings?: Record<string, unknown> }): boolean {
  return item.type === 'station' && item.stationType === 'avatar' && isCellLook(item.settings);
}
