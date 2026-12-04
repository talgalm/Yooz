export interface AccentTokens {
  accent: string;
  accentInk: string;
  accentPress: string;
  accentDeep: string;
  accentTint: string;
  accentSoft: string;
  inkRgb: string;
}

export const INK = '#1D1424';
const WHITE = '#FFFFFF';
const MIN_CONTRAST = 4.5;
const PRESS_STEP = 0.08;
const DEEP_STEP = 0.16;
const DARKEN_STEP = 0.02;

export const DEFAULT_ACCENT: AccentTokens = {
  accent: '#721BA0',
  accentInk: WHITE,
  accentPress: '#4F0073',
  accentDeep: '#34004E',
  accentTint: '#E8CCFF',
  accentSoft: '#F4E7FF',
  inkRgb: '255, 255, 255',
};

type Rgb = [number, number, number];
type Oklab = [number, number, number];

function parseHex(value: string): Rgb | null {
  const hex = value.trim().replace(/^#/, '');
  const full = hex.length === 3 ? hex.split('').map((c) => c + c).join('') : hex;
  if (!/^[0-9a-f]{6}$/i.test(full)) return null;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255) as Rgb;
}

function toHex(rgb: Rgb): string {
  return `#${rgb.map((c) => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
}

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c: number) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function toOklab(rgb: Rgb): Oklab {
  const [r, g, b] = rgb.map(toLinear);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function fromOklab([L, a, b]: Oklab): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => fromLinear(Math.min(1, Math.max(0, c)))) as Rgb;
}

function shiftLightness(rgb: Rgb, delta: number): Rgb {
  const [L, a, b] = toOklab(rgb);
  return fromOklab([Math.max(0, L + delta), a, b]);
}

function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map(toLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(first: string, second: string): number {
  const a = parseHex(first);
  const b = parseHex(second);
  if (!a || !b) return 1;
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

function mix(top: Rgb, bottom: Rgb, amount: number): Rgb {
  return top.map((c, i) => c * amount + bottom[i] * (1 - amount)) as Rgb;
}

function readableAccent(rgb: Rgb): { accent: Rgb; ink: string } {
  if (contrast(toHex(rgb), WHITE) >= MIN_CONTRAST) return { accent: rgb, ink: WHITE };
  if (contrast(toHex(rgb), INK) >= MIN_CONTRAST) return { accent: rgb, ink: INK };
  let darker = rgb;
  while (contrast(toHex(darker), WHITE) < MIN_CONTRAST && toOklab(darker)[0] > 0) darker = shiftLightness(darker, -DARKEN_STEP);
  return { accent: darker, ink: WHITE };
}

function readableTint(ink: Rgb, accent: Rgb): Rgb {
  for (let amount = 0.72; amount < 1; amount += 0.04) {
    const tint = mix(ink, accent, amount);
    if (contrast(toHex(tint), toHex(accent)) >= MIN_CONTRAST) return tint;
  }
  return ink;
}

export function themeFromActivity(theme?: { mainColor?: string | null } | null): AccentTokens {
  const base = theme?.mainColor ? parseHex(theme.mainColor) : null;
  if (!base || toHex(base) === DEFAULT_ACCENT.accent) return DEFAULT_ACCENT;
  const { accent, ink } = readableAccent(base);
  const inkRgb = parseHex(ink) as Rgb;
  return {
    accent: toHex(accent),
    accentInk: ink,
    accentPress: toHex(shiftLightness(accent, -PRESS_STEP)),
    accentDeep: toHex(shiftLightness(accent, -DEEP_STEP)),
    accentTint: toHex(readableTint(inkRgb, accent)),
    accentSoft: toHex(mix(accent, [1, 1, 1], 0.12)),
    inkRgb: inkRgb.map((c) => Math.round(c * 255)).join(', '),
  };
}

export function accentVariables(tokens: AccentTokens): Record<string, string> {
  return {
    '--accent': tokens.accent,
    '--accent-ink': tokens.accentInk,
    '--accent-press': tokens.accentPress,
    '--accent-deep': tokens.accentDeep,
    '--accent-tint': tokens.accentTint,
    '--accent-soft': tokens.accentSoft,
    '--ink-rgb': tokens.inkRgb,
  };
}
