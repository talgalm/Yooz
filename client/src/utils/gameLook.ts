import {
  FIRST_BACKGROUND_COLOR, gameDesignSourceOf, gameDesignToSave, isDesignableGameType, parseGameDesign,
  type GameBackground, type GameDesign,
} from './gameDesign';
import { embeddedDesignToSave, embeddedTheme, type EmbeddedTheme } from './embeddedGameDesign';
import { gameStyleOf, triviaModeFor, type GameStyle } from './gameStyle';

export type GameLook = GameStyle | 'recolored' | 'neutralRecolored';

export interface GameLookChoice {
  style: GameStyle;
  ownColors: boolean;
  design: GameDesign;
}

export const NEW_GAME_LOOK: GameLookChoice = { style: 'neutral', ownColors: false, design: {} };
export const NEW_CHARACTER_LOOK: GameLookChoice = { style: 'classic', ownColors: false, design: {} };

const FIRST_BACKGROUND: GameBackground = { kind: 'color', color: FIRST_BACKGROUND_COLOR };

const EVERY_LOOK: readonly GameLook[] = ['classic', 'recolored', 'neutral', 'neutralRecolored', 'case47'];
const REDESIGNED_LOOKS: readonly GameLook[] = ['neutral', 'neutralRecolored', 'case47'];
const RECOLORED: Partial<Record<GameStyle, GameLook>> = { classic: 'recolored', neutral: 'neutralRecolored' };
const CHARACTER_LOOKS: readonly GameLook[] = ['classic', 'case47'];

export function gameLooksFor(type: string): readonly GameLook[] {
  if (type === 'investigation') return REDESIGNED_LOOKS;
  if (type === 'avatar') return CHARACTER_LOOKS;
  return type === 'puzzle' || isDesignableGameType(type) ? EVERY_LOOK : [];
}

export function lookOf({ style, ownColors }: GameLookChoice): GameLook {
  return (ownColors && RECOLORED[style]) || style;
}

export function withLook(choice: GameLookChoice, look: GameLook): GameLookChoice {
  if (look === lookOf(choice)) return choice;
  if (look !== 'recolored' && look !== 'neutralRecolored') return { ...choice, style: look, ownColors: false };
  return {
    style: look === 'recolored' ? 'classic' : 'neutral',
    ownColors: true,
    design: { background: FIRST_BACKGROUND, ...choice.design },
  };
}

export function embeddedThemeOf({ style, ownColors }: GameLookChoice): EmbeddedTheme {
  if (style === 'case47') return 'case47';
  return ownColors ? 'custom' : 'activity';
}

export function embeddedLook(theme: EmbeddedTheme, rawDesign: unknown): GameLookChoice {
  return {
    style: theme === 'case47' ? 'case47' : 'neutral',
    ownColors: theme === 'neutral' || theme === 'custom',
    design: parseGameDesign(rawDesign),
  };
}

export function savedGameLook(type: string, settings: Record<string, unknown>): GameLookChoice {
  if (type === 'puzzle' && settings.puzzleVariant === 'jigsaw') {
    return embeddedLook(embeddedTheme(settings.jigsawTheme, 'activity'), settings.design);
  }
  const style = type === 'puzzle' ? 'classic' : gameStyleOf(settings);
  return {
    style,
    ownColors: style !== 'case47' && gameDesignSourceOf(settings.design) === 'custom',
    design: parseGameDesign(settings.design),
  };
}

export function gameLookToSave(type: string, choice: GameLookChoice): Record<string, unknown> {
  if (gameLooksFor(type).length === 0) return {};
  if (type === 'avatar') return { gameStyle: choice.style };
  if (type === 'puzzle' && choice.style !== 'classic') {
    const jigsawTheme = embeddedThemeOf(choice);
    return { puzzleVariant: 'jigsaw', jigsawTheme, design: embeddedDesignToSave(jigsawTheme, choice.design) };
  }
  const design = gameDesignToSave(choice.ownColors ? 'custom' : 'activity', choice.design);
  if (type === 'puzzle') return { design };
  return {
    gameStyle: choice.style,
    ...(type === 'trivia' && { triviaMode: triviaModeFor(choice.style) }),
    design,
  };
}
