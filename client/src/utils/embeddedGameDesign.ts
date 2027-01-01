import { parseGameDesign, type GameDesign, type GameDesignCssVars } from './gameDesign';
import { newLookDesign } from './newLookColors';

export type EmbeddedTheme = 'activity' | 'neutral' | 'case47' | 'custom';

export function embeddedTheme(raw: unknown, fallback: EmbeddedTheme): EmbeddedTheme {
  return raw === 'activity' || raw === 'neutral' || raw === 'case47' || raw === 'custom' ? raw : fallback;
}

export function embeddedDesignToSave(theme: EmbeddedTheme, design: GameDesign) {
  if (theme === 'activity') return undefined;
  return theme === 'custom' ? parseGameDesign(design) : {};
}

export function embeddedDesignVars(theme: EmbeddedTheme, raw: unknown): GameDesignCssVars | null {
  if (theme === 'case47') return null;
  return newLookDesign(theme === 'neutral' ? {} : parseGameDesign(raw)).cssVars;
}
