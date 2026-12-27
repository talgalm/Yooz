import { createContext, useContext } from 'react';
import { DEFAULT_PALETTE, type ActivityPalette } from '../utils/activityPalette';

export const ActivityPaletteContext = createContext<ActivityPalette>(DEFAULT_PALETTE);

export function useActivityPalette(): ActivityPalette {
  return useContext(ActivityPaletteContext);
}
