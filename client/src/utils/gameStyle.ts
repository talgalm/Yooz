export type GameStyle = 'classic' | 'neutral' | 'case47';

export const GAME_STYLES: readonly GameStyle[] = ['classic', 'neutral', 'case47'];

function isGameStyle(value: unknown): value is GameStyle {
  return GAME_STYLES.includes(value as GameStyle);
}

export function gameStyleOf(settings: Record<string, unknown> | undefined): GameStyle {
  const saved = settings?.gameStyle;
  if (isGameStyle(saved)) return saved;
  if (settings?.archiveMode === true || settings?.machineMode === true) return 'case47';
  if (settings?.triviaMode === 'stage') return 'neutral';
  return 'classic';
}

export function triviaModeFor(style: GameStyle): 'classic' | 'stage' {
  return style === 'classic' ? 'classic' : 'stage';
}
