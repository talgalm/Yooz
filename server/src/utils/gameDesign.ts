import type { GameBackground, GameDesign } from '../types';

const HEX_COLOR = /^#[0-9a-f]{6}$/i;
const MAX_BACKGROUND_OVERLAY = 0.8;
const MAX_URL_LENGTH = 2048;

function isHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR.test(value);
}

function sanitizeBackground(raw: unknown): GameBackground | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const bg = raw as Record<string, unknown>;
  if (bg.kind === 'color' && isHexColor(bg.color)) return { kind: 'color', color: bg.color };
  if (bg.kind !== 'image' || typeof bg.url !== 'string') return undefined;
  const url = bg.url.trim();
  if (!url || url.length > MAX_URL_LENGTH) return undefined;
  const overlay = typeof bg.overlay === 'number' && Number.isFinite(bg.overlay)
    ? Math.max(-MAX_BACKGROUND_OVERLAY, Math.min(MAX_BACKGROUND_OVERLAY, bg.overlay))
    : 0;
  return overlay ? { kind: 'image', url, overlay } : { kind: 'image', url };
}

export function sanitizeGameDesign(raw: unknown): GameDesign | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const source = raw as Record<string, unknown>;
  const design: GameDesign = {};
  const background = sanitizeBackground(source.background);
  if (background) design.background = background;
  if (isHexColor(source.textColor)) design.textColor = source.textColor;
  if (isHexColor(source.cardColor)) design.cardColor = source.cardColor;
  return Object.keys(design).length > 0 ? design : undefined;
}

export function hasOwnGameDesign(settings: Record<string, unknown>): boolean {
  const design = settings.design;
  return Boolean(design) && typeof design === 'object' && !Array.isArray(design);
}

export function withActivityGameDesign(
  settings: Record<string, unknown>,
  activityDesign: GameDesign | undefined,
): Record<string, unknown> {
  if (!activityDesign || hasOwnGameDesign(settings)) return settings;
  return { ...settings, design: activityDesign };
}
