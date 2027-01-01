import { resolveGameDesign, shadeHex, type GameDesign, type GameDesignCssVars, type ResolvedGameDesign } from './gameDesign';
import { hexTone, retoneHex, toneHex, type Tone } from './recolour';
import type { RayScene } from './sceneRays';
import { isDarkColor, luminanceOf } from './themeInk';

const TEAL = { hue: 187, saturation: 0.6, lightness: 0.335 };
const STAGE_BLUE = { hue: 234, saturation: 0.62, lightness: 0.33 };
const MACHINE_BASE_HUE = 39;
const MAX_MACHINE_TINT = 0.4;
const BUTTON = '#146e79';
const INK = '#16324b';
const DARK_PAPER = '#12213a';

const ROOM = ['#67c0bc', '#227d89', '#115362'] as const;
const ROOM_GLOW = 0.35;
const STAGE_HUE_SPREAD = 0.25;
const AMBER_HUE = 40;
const YELLOW_ENDS = 60;
const GREEN_STARTS = 90;
const WHITE_TEXT_LUMINANCE = 0.18;
const DARKEN_STEP = 0.01;

const ROOM_PARTS = {
  ink: INK,
  board: '#24475b',
  'board-low': '#112c40',
  meter: '#26bead',
  'meter-low': '#006b68',
  pill: '#1e524f',
  'pill-low': '#051f26',
  groove: '#092326',
  'groove-edge': '#779d8b',
  glow: '#3cf0d5',
  'glow-low': '#107468',
  metal: '#46575b',
  'metal-low': '#263336',
  'metal-high': '#7a8c8f',
  surround: '#0c3544',
  'button-base': '#04303a',
  hole: '#071d25f3',
};

const STAGE_PARTS = {
  floor: '#060649',
  'floor-dim': '#070430ad',
  'title-edge': '#181260',
  'title-shine': '#d7f3ff',
  'title-side': '#8fb5fa',
  'title-depth': '#4657cf',
  'title-base': '#160853',
  shade: '#05023fc9',
  trail: '#b4c5ff52',
  done: '#39e7ff',
  'done-glow': '#169ffa',
  'dial-edge': '#838fff61',
  'dial-glow': '#166ffc6b',
  dial: '#202a80',
  'dial-low': '#080942',
  ring: '#5defff',
  track: '#303574',
  line: '#75bbfa',
  box: '#4256cd',
  'box-mid': '#202b88',
  'box-low': '#15175e',
  'box-edge': '#13114b',
  'box-base': '#09073e',
  'box-halo': '#094de652',
  'box-lip': '#06054773',
  beam: '#95f7ff',
  'beam-glow': '#81e5ff87',
  choice: '#e2edff',
  'choice-ink': '#19194e',
  'choice-lip': '#b6c8fc',
  'choice-side': '#6377c7',
  'choice-base': '#13135a',
  badge: '#5055d6',
  'badge-low': '#262898',
};

const FLOOR_PARTS: readonly string[] = ['floor', 'floor-dim', 'title-edge', 'title-shine', 'title-side', 'title-depth', 'title-base', 'shade'];

export type StagePart = keyof typeof STAGE_PARTS;

export function stagePart(part: StagePart): string {
  return `var(--game-stage-${part}, ${STAGE_PARTS[part]})`;
}

function amberShare(hue: number): number {
  if (hue <= AMBER_HUE || hue >= GREEN_STARTS) return 0;
  return hue <= YELLOW_ENDS ? 1 : (GREEN_STARTS - hue) / (GREEN_STARTS - YELLOW_ENDS);
}

function darkEnoughForWhiteText(tone: Tone): Tone {
  const dark = { ...tone, lightness: Math.min(tone.lightness, TEAL.lightness) };
  if (dark.lightness < tone.lightness) dark.hue -= (tone.hue - AMBER_HUE) * amberShare(tone.hue);
  while ((luminanceOf(toneHex(dark)) ?? 0) > WHITE_TEXT_LUMINANCE) dark.lightness -= DARKEN_STEP;
  return dark;
}

function stageScene(file: string): RayScene {
  return {
    image: `/assets/games/trivia-stage/${file}.webp`,
    colouring: { reference: STAGE_BLUE, keepsGold: true, hueSpread: STAGE_HUE_SPREAD },
    toneFor: darkEnoughForWhiteText,
  };
}

export const WIDE_STAGE = stageScene('stage');
export const TALL_STAGE = stageScene('mobile');
export const STAGE_CUBE = stageScene('cube');
export const STAGE_CUP = stageScene('cup');

function roomStops(color: string | undefined): readonly string[] {
  const tone = color && hexTone(color);
  if (!tone) return ROOM;
  const edge = { ...tone, lightness: tone.lightness * (0.68 + 0.3 * tone.lightness ** 2) };
  return [shadeHex(color, ROOM_GLOW), color, toneHex(edge)];
}

export function roomBackdrop(color?: string): string {
  const [light, middle, dark] = roomStops(color);
  return `radial-gradient(ellipse at 48% 35%, ${light}, ${middle} 65%, ${dark})`;
}

function roomShade(hex: string, color: string): string {
  return retoneHex(hex, TEAL, darkEnoughForWhiteText(hexTone(color) ?? TEAL));
}

function stageShade(hex: string, color: string): string {
  return retoneHex(hex, STAGE_BLUE, darkEnoughForWhiteText(hexTone(color) ?? STAGE_BLUE));
}

export function newLookEdges(gameType: string, edges: { top: string; bottom: string }, color: string) {
  if (gameType !== 'trivia') return { top: color, bottom: color };
  return { top: stageShade(edges.top, color), bottom: stageShade(edges.bottom, color) };
}

function surroundingColor({ background, cardColor }: GameDesign): string | undefined {
  if (background?.kind === 'color') return background.color;
  return background?.kind === 'image' ? cardColor : undefined;
}

export function newLookSwatches(design: GameDesign): { textColor: string; cardColor: string } {
  const color = surroundingColor(design);
  return color
    ? { textColor: roomShade(INK, color), cardColor: roomShade(BUTTON, color) }
    : { textColor: INK, cardColor: BUTTON };
}

function machineVars(color: string): GameDesignCssVars {
  const { hue, saturation } = hexTone(color) ?? TEAL;
  return {
    '--game-machine-turn': `${Math.round(hue - MACHINE_BASE_HUE)}deg`,
    '--game-machine-tint': String(Math.round(Math.min(MAX_MACHINE_TINT, saturation / 2) * 100) / 100),
  };
}

function roomVars(color: string): GameDesignCssVars {
  const parts = Object.entries(ROOM_PARTS).map(([part, hex]) => [`--game-${part}`, roomShade(hex, color)]);
  return { ...Object.fromEntries(parts), ...machineVars(color), '--game-shadow': '0 0 0' };
}

export function newLookDesign(design: GameDesign): ResolvedGameDesign {
  const color = surroundingColor(design);
  const background = design.background?.kind === 'color' ? undefined : design.background;
  const cardColor = design.cardColor ?? (color && roomShade(BUTTON, color));
  const { backdrop: picture, cssVars } = resolveGameDesign({ ...design, background, cardColor });
  const backdrop = design.background?.kind === 'color' ? roomBackdrop(design.background.color) : picture;
  if (color) Object.assign(cssVars, roomVars(color));
  if (backdrop) cssVars['--game-backdrop'] = backdrop;
  const dark = color ? roomShade(DARK_PAPER, color) : DARK_PAPER;
  if (cardColor) cssVars['--game-button-text'] = isDarkColor(cardColor) ? '#ffffff' : dark;
  if (design.textColor) cssVars['--game-paper'] = isDarkColor(design.textColor) ? '#ffffff' : dark;
  return { backdrop, cssVars };
}

function stageVars(floor: string | undefined, cards: string | undefined): GameDesignCssVars {
  return Object.fromEntries(Object.entries(STAGE_PARTS).flatMap(([part, hex]) => {
    const color = FLOOR_PARTS.includes(part) ? floor : cards;
    return color ? [[`--game-stage-${part}`, stageShade(hex, color)]] : [];
  }));
}

export interface StageDesign extends ResolvedGameDesign {
  floorColor: string | null;
}

export function stageDesign(design: GameDesign): StageDesign {
  const floor = surroundingColor(design);
  const background = design.background?.kind === 'color' ? undefined : design.background;
  const { backdrop, cssVars } = resolveGameDesign({ ...design, background });
  return { backdrop, cssVars: { ...cssVars, ...stageVars(floor, design.cardColor ?? floor) }, floorColor: floor ?? null };
}
