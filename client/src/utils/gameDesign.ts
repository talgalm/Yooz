import { isDarkColor } from './themeInk';

export type GameBackground =
  | { kind: 'default' }
  | { kind: 'color'; color: string }
  | { kind: 'image'; url: string; overlay?: number };

export interface GameDesign {
  background?: GameBackground;
  textColor?: string;
  cardColor?: string;
}

export const DESIGNABLE_GAME_TYPES: readonly string[] = ['trueFalse', 'order', 'trivia'];

export function isDesignableGameType(type: string): boolean {
  return DESIGNABLE_GAME_TYPES.includes(type);
}

export const GAME_DESIGN_DEFAULTS = {
  textColor: '#ffffff',
  titleStroke: '#155724',
  cardColor: '#4a148c',
  cardBackground: '#f8f8ff',
  accentFill: '#8E24AA',
  accentBorder: '#4A148C',
  backgroundColor: '#2d1b4e',
  previewBackdrop: "#2d1b4e url('/images/true-false-play-bg.png') center center / cover no-repeat",
} as const;

const DEFAULT_PREVIEW_BACKDROPS: Record<string, string> = {
  trueFalse: GAME_DESIGN_DEFAULTS.previewBackdrop,
  order: "#5e7f4a url('/images/order-bg.webp') center center / cover no-repeat",
  puzzle: "#1f7a46 url('/images/puzzle-rest-bg.png') center center / cover no-repeat",
  trivia: "#a8c76a url('/images/true-false-play-bg.png') center center / cover no-repeat",
};

export function defaultPreviewBackdrop(gameType: string | undefined): string {
  return (gameType && DEFAULT_PREVIEW_BACKDROPS[gameType]) || GAME_DESIGN_DEFAULTS.previewBackdrop;
}

export const FIRST_BACKGROUND_COLOR = '#1f2a44';

export const MAX_BACKGROUND_OVERLAY = 0.8;

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR.test(value);
}

function hexChannels(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

export function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexChannels(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function shadeHex(hex: string, amount: number): string {
  const target = amount < 0 ? 0 : 255;
  const weight = Math.min(1, Math.abs(amount));
  return `#${hexChannels(hex)
    .map((channel) => Math.round(channel + (target - channel) * weight).toString(16).padStart(2, '0'))
    .join('')}`;
}

function clampOverlay(value: unknown): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.max(-MAX_BACKGROUND_OVERLAY, Math.min(MAX_BACKGROUND_OVERLAY, value));
}

function parseBackground(raw: unknown): GameBackground | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const bg = raw as Record<string, unknown>;
  if (bg.kind === 'color' && isHexColor(bg.color)) return { kind: 'color', color: bg.color };
  if (bg.kind === 'image' && typeof bg.url === 'string' && bg.url.trim()) {
    const overlay = clampOverlay(bg.overlay);
    return overlay ? { kind: 'image', url: bg.url.trim(), overlay } : { kind: 'image', url: bg.url.trim() };
  }
  return undefined;
}

export function parseGameDesign(raw: unknown): GameDesign {
  if (!raw || typeof raw !== 'object') return {};
  const source = raw as Record<string, unknown>;
  const design: GameDesign = {};
  const background = parseBackground(source.background);
  if (background) design.background = background;
  if (isHexColor(source.textColor)) design.textColor = source.textColor;
  if (isHexColor(source.cardColor)) design.cardColor = source.cardColor;
  return design;
}

export function compactGameDesign(design: GameDesign): GameDesign | undefined {
  const parsed = parseGameDesign(design);
  return Object.keys(parsed).length > 0 ? parsed : undefined;
}

export type GameDesignSource = 'activity' | 'custom';

export function gameDesignSourceOf(rawDesign: unknown): GameDesignSource {
  return rawDesign && typeof rawDesign === 'object' && !Array.isArray(rawDesign) ? 'custom' : 'activity';
}

export function withActivityGameDesign(
  settings: Record<string, unknown>,
  activityDesign: GameDesign | undefined,
): Record<string, unknown> {
  const design = activityDesign && compactGameDesign(activityDesign);
  if (!design || gameDesignSourceOf(settings.design) === 'custom') return settings;
  return { ...settings, design };
}

export function gameDesignToSave(source: GameDesignSource, design: GameDesign): GameDesign | undefined {
  return source === 'custom' ? compactGameDesign(design) ?? {} : undefined;
}

export function backgroundCss(background: GameBackground | undefined): string | null {
  if (!background || background.kind === 'default') return null;
  if (background.kind === 'color') return background.color;
  const overlay = clampOverlay(background.overlay);
  const image = `url(${JSON.stringify(background.url)}) center center / cover no-repeat ${GAME_DESIGN_DEFAULTS.backgroundColor}`;
  if (!overlay) return image;
  const tint = overlay < 0 ? `rgba(0, 0, 0, ${-overlay})` : `rgba(255, 255, 255, ${overlay})`;
  return `linear-gradient(${tint}, ${tint}), ${image}`;
}

export type GameDesignCssVars = Record<`--game-${string}`, string>;

export interface ResolvedGameDesign {
  backdrop: string | null;
  cssVars: GameDesignCssVars;
}

export function resolveGameDesign(design: GameDesign): ResolvedGameDesign {
  const backdrop = backgroundCss(design.background);
  const cssVars: GameDesignCssVars = {};
  if (backdrop) cssVars['--game-backdrop'] = backdrop;
  if (design.textColor) {
    const dark = isDarkColor(design.textColor);
    cssVars['--game-text'] = design.textColor;
    cssVars['--game-title-stroke'] = dark ? 'rgba(255, 255, 255, 0.85)' : 'rgba(0, 0, 0, 0.55)';
    cssVars['--game-text-shadow'] = dark ? 'rgba(255, 255, 255, 0.6)' : 'rgba(0, 0, 0, 0.35)';
  }
  if (design.cardColor) {
    const ink = design.cardColor;
    cssVars['--game-card-ink'] = ink;
    cssVars['--game-card-ink-soft'] = hexToRgba(ink, 0.8);
    cssVars['--game-card-divider'] = hexToRgba(ink, 0.18);
    cssVars['--game-card-shadow'] = `0 10px 32px ${hexToRgba(ink, 0.38)}, 0 4px 12px ${hexToRgba(shadeHex(ink, -0.4), 0.22)}`;
    cssVars['--game-accent-fill'] = ink;
    cssVars['--game-accent-border'] = shadeHex(ink, -0.4);
  }
  return { backdrop, cssVars };
}
