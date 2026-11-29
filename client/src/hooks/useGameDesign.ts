import { useMemo, type CSSProperties } from 'react';
import { parseGameDesign, resolveGameDesign } from '../utils/gameDesign';

export interface GameDesignStyle {
  backdrop: string | null;
  style: CSSProperties;
}

export function useGameDesign(settings: Record<string, unknown>): GameDesignStyle {
  const rawDesign = settings.design;
  return useMemo(() => {
    const { backdrop, cssVars } = resolveGameDesign(parseGameDesign(rawDesign));
    return { backdrop, style: cssVars as CSSProperties };
  }, [rawDesign]);
}
