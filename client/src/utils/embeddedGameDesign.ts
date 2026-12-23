import { parseGameDesign, resolveGameDesign, type GameDesign, type GameDesignCssVars } from './gameDesign';
import { isDarkColor } from './themeInk';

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
  const design = theme === 'neutral' ? {} : parseGameDesign(raw);
  const { cssVars } = resolveGameDesign(design);
  if (design.cardColor) cssVars['--game-button-text'] = isDarkColor(design.cardColor) ? '#ffffff' : '#12213a';
  if (design.textColor) cssVars['--game-paper'] = isDarkColor(design.textColor) ? '#ffffff' : '#12213a';
  return cssVars;
}
