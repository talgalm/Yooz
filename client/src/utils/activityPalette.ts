import { DEFAULT_ACCENT, contrast, themeFromActivity } from './themeFromActivity';

export interface ActivityPalette {
  pageTop: string;
  pageBottom: string;
  accent: string;
  accentInk: string;
  accentDeep: string;
  accentEdge: string;
  star: string;
  frame: string;
  frameEdge: string;
  frameGlow: string;
  frameDrop: string;
  frameTitle: string;
  paper: string;
  paperInk: string;
  note: string;
}

export const DEFAULT_PALETTE: ActivityPalette = {
  pageTop: '#5c1a9e',
  pageBottom: '#1e0050',
  accent: '#7c3aed',
  accentInk: '#ffffff',
  accentDeep: '#4c1d95',
  accentEdge: '#c4b5fd',
  star: '#ffca28',
  frame: '#632e7d',
  frameEdge: '#2c1537',
  frameGlow: '#9248a3',
  frameDrop: '#254418',
  frameTitle: '#ffffff',
  paper: '#ffffff',
  paperInk: '#3F3E2F',
  note: '#f8f9e8',
};

const BUILT_IN_PALETTES: Record<string, ActivityPalette> = {
  case47: {
    pageTop: '#4a3221',
    pageBottom: '#1d1510',
    accent: '#de8117',
    accentInk: '#1d1510',
    accentDeep: '#5b3a1c',
    accentEdge: '#c99b54',
    star: '#f4b752',
    frame: '#3a2718',
    frameEdge: '#120c07',
    frameGlow: '#966b38',
    frameDrop: '#120c07',
    frameTitle: '#ffe6b0',
    paper: '#f7ecd6',
    paperInk: '#2a1c10',
    note: '#ecdcbd',
  },
  ocean: {
    pageTop: '#2a6f93',
    pageBottom: '#0e3a58',
    accent: '#13719f',
    accentInk: '#ffffff',
    accentDeep: '#0b3c57',
    accentEdge: '#9fdcf0',
    star: '#ffca28',
    frame: '#1f5f80',
    frameEdge: '#0a2638',
    frameGlow: '#5ed4f5',
    frameDrop: '#0a2638',
    frameTitle: '#ffffff',
    paper: '#ffffff',
    paperInk: '#16384d',
    note: '#e6f4fa',
  },
  desert: {
    pageTop: '#93601f',
    pageBottom: '#3f250c',
    accent: '#a0520f',
    accentInk: '#ffffff',
    accentDeep: '#4a2a0c',
    accentEdge: '#e9c98a',
    star: '#f0c860',
    frame: '#80501e',
    frameEdge: '#2e1a08',
    frameGlow: '#f0c860',
    frameDrop: '#2e1a08',
    frameTitle: '#ffffff',
    paper: '#ffffff',
    paperInk: '#3d2710',
    note: '#faf0dd',
  },
  office: {
    pageTop: '#76664f',
    pageBottom: '#3a2e1e',
    accent: '#6b5a3e',
    accentInk: '#ffffff',
    accentDeep: '#3a2e1e',
    accentEdge: '#d6c49c',
    star: '#e8c878',
    frame: '#6b5a3e',
    frameEdge: '#2a2116',
    frameGlow: '#e8c878',
    frameDrop: '#2a2116',
    frameTitle: '#ffffff',
    paper: '#ffffff',
    paperInk: '#3a2e1e',
    note: '#f4eee1',
  },
};

const WHITE = '#ffffff';
const BLACK = '#000000';
const READABLE = 4.5;
const READABLE_ON_STAR_AND_WHITE = 7;
const DARKEN_STEP = 0.06;

function channels(hex: string): number[] {
  const value = hex.replace(/^#/, '');
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16));
}

function mixHex(top: string, bottom: string, amount: number): string {
  const a = channels(top);
  const b = channels(bottom);
  return `#${a.map((c, i) => Math.round(c * amount + b[i] * (1 - amount)).toString(16).padStart(2, '0')).join('')}`;
}

function darkAgainstWhite(hex: string, target: number): string {
  let color = hex;
  for (let amount = 1 - DARKEN_STEP; contrast(color, WHITE) < target && amount > 0; amount -= DARKEN_STEP) {
    color = mixHex(hex, BLACK, amount);
  }
  return color;
}

function customPalette(mainColor: string): ActivityPalette | null {
  const tokens = themeFromActivity({ mainColor });
  if (tokens === DEFAULT_ACCENT) return null;
  const pageTop = darkAgainstWhite(tokens.accentDeep, READABLE);
  const deep = darkAgainstWhite(tokens.accentDeep, READABLE_ON_STAR_AND_WHITE);
  return {
    pageTop,
    pageBottom: mixHex(pageTop, BLACK, 0.5),
    accent: tokens.accent,
    accentInk: tokens.accentInk,
    accentDeep: deep,
    accentEdge: mixHex(tokens.accent, WHITE, 0.45),
    star: DEFAULT_PALETTE.star,
    frame: pageTop,
    frameEdge: mixHex(pageTop, BLACK, 0.4),
    frameGlow: mixHex(tokens.accent, WHITE, 0.7),
    frameDrop: mixHex(pageTop, BLACK, 0.4),
    frameTitle: WHITE,
    paper: WHITE,
    paperInk: DEFAULT_PALETTE.paperInk,
    note: mixHex(tokens.accent, WHITE, 0.1),
  };
}

export function activityPalette(theme?: string, customTheme?: { mainColor?: string | null } | null): ActivityPalette {
  const custom = customTheme?.mainColor ? customPalette(customTheme.mainColor) : null;
  if (custom) return custom;
  return (theme && BUILT_IN_PALETTES[theme]) || DEFAULT_PALETTE;
}

export function paletteVariables(palette: ActivityPalette): Record<string, string> {
  return {
    '--palette-page-top': palette.pageTop,
    '--palette-page-bottom': palette.pageBottom,
    '--palette-accent': palette.accent,
    '--palette-accent-ink': palette.accentInk,
    '--palette-accent-deep': palette.accentDeep,
    '--palette-accent-edge': palette.accentEdge,
    '--palette-star': palette.star,
    '--palette-frame': palette.frame,
    '--palette-frame-edge': palette.frameEdge,
    '--palette-frame-glow': palette.frameGlow,
    '--palette-frame-drop': palette.frameDrop,
    '--palette-frame-title': palette.frameTitle,
    '--palette-paper': palette.paper,
    '--palette-paper-ink': palette.paperInk,
    '--palette-note': palette.note,
    '--palette-accent-glow': `${palette.accent}66`,
    '--palette-accent-soft': `${palette.accent}2e`,
  };
}

export function themedVariables(palette: ActivityPalette | null): Record<string, string> {
  return palette && palette !== DEFAULT_PALETTE ? paletteVariables(palette) : {};
}
