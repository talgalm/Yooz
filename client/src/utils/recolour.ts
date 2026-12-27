export interface Tone {
  hue: number;
  saturation: number;
  lightness: number;
}

const HUE_SPREAD = 0.5;
const MIN_TARGET_LIGHTNESS = 0.1;
const MAX_TARGET_LIGHTNESS = 0.8;
const MIN_GAMMA = 0.35;
const MAX_GAMMA = 3;
const MIN_SOURCE_SATURATION = 0.05;
const TONE_SAMPLES = 40000;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function rgbTone(r: number, g: number, b: number): Tone {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const lightness = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) return { hue: 0, saturation: 0, lightness };
  const saturation = Math.min(1, delta / (1 - Math.abs(2 * lightness - 1)));
  const sector = max === red ? ((green - blue) / delta) % 6 : max === green ? (blue - red) / delta + 2 : (red - green) / delta + 4;
  return { hue: (sector * 60 + 360) % 360, saturation, lightness };
}

export function toneRgb({ hue, saturation, lightness }: Tone): [number, number, number] {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const sector = (((hue % 360) + 360) % 360) / 60;
  const second = chroma * (1 - Math.abs((sector % 2) - 1));
  const [r, g, b] =
    sector < 1 ? [chroma, second, 0]
    : sector < 2 ? [second, chroma, 0]
    : sector < 3 ? [0, chroma, second]
    : sector < 4 ? [0, second, chroma]
    : sector < 5 ? [second, 0, chroma]
    : [chroma, 0, second];
  const floor = lightness - chroma / 2;
  return [(r + floor) * 255, (g + floor) * 255, (b + floor) * 255];
}

export function hexTone(hex: string): Tone | null {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return null;
  const value = parseInt(match[1], 16);
  return rgbTone((value >> 16) & 255, (value >> 8) & 255, value & 255);
}

function backgroundWeight(artMask: Uint8ClampedArray | null, index: number): number {
  return artMask ? 1 - artMask[index + 3] / 255 : 1;
}

function hueOf(red: number, green: number, blue: number, max: number, delta: number): number {
  const sector = max === red ? ((green - blue) / delta) % 6 : max === green ? (blue - red) / delta + 2 : (red - green) / delta + 4;
  return (sector * 60 + 360) % 360;
}

export function toneOf(pixels: Uint8ClampedArray, artMask: Uint8ClampedArray | null = null): Tone {
  const stride = Math.max(4, Math.floor(pixels.length / 4 / TONE_SAMPLES) * 4);
  let sin = 0;
  let cos = 0;
  let saturation = 0;
  let lightness = 0;
  let weight = 0;
  for (let index = 0; index < pixels.length; index += stride) {
    const share = backgroundWeight(artMask, index);
    if (share === 0) continue;
    const tone = rgbTone(pixels[index], pixels[index + 1], pixels[index + 2]);
    const angle = (tone.hue * Math.PI) / 180;
    sin += Math.sin(angle) * tone.saturation * share;
    cos += Math.cos(angle) * tone.saturation * share;
    saturation += tone.saturation * share;
    lightness += tone.lightness * share;
    weight += share;
  }
  if (weight === 0) return { hue: 0, saturation: 0, lightness: 0.5 };
  return {
    hue: ((Math.atan2(sin, cos) * 180) / Math.PI + 360) % 360,
    saturation: saturation / weight,
    lightness: lightness / weight,
  };
}

function lightnessCurve(gamma: number): Float64Array {
  const curve = new Float64Array(511);
  for (let sum = 0; sum <= 510; sum += 1) curve[sum] = (sum / 510) ** gamma;
  return curve;
}

function channel(p: number, q: number, hue: number): number {
  const turn = hue < 0 ? hue + 1 : hue > 1 ? hue - 1 : hue;
  if (turn < 1 / 6) return p + (q - p) * 6 * turn;
  if (turn < 1 / 2) return q;
  if (turn < 2 / 3) return p + (q - p) * (2 / 3 - turn) * 6;
  return p;
}

export function recolourPixels(pixels: Uint8ClampedArray, target: Tone, artMask: Uint8ClampedArray | null = null): void {
  const source = toneOf(pixels, artMask);
  const targetLightness = clamp(target.lightness, MIN_TARGET_LIGHTNESS, MAX_TARGET_LIGHTNESS);
  const gamma = clamp(Math.log(targetLightness) / Math.log(clamp(source.lightness, 0.01, 0.99)), MIN_GAMMA, MAX_GAMMA);
  const curve = lightnessCurve(gamma);
  const saturationScale = target.saturation / Math.max(source.saturation, MIN_SOURCE_SATURATION);
  for (let index = 0; index < pixels.length; index += 4) {
    const share = backgroundWeight(artMask, index);
    if (share === 0) continue;
    const red = pixels[index];
    const green = pixels[index + 1];
    const blue = pixels[index + 2];
    const max = Math.max(red, green, blue);
    const min = Math.min(red, green, blue);
    const delta = max - min;
    const sum = max + min;
    const lightness = curve[sum];
    let r = lightness;
    let g = lightness;
    let b = lightness;
    if (delta > 0) {
      const saturation = Math.min(1, (delta / (255 - Math.abs(sum - 255))) * saturationScale);
      const drift = ((hueOf(red, green, blue, max, delta) - source.hue + 540) % 360) - 180;
      const hue = ((((target.hue + drift * HUE_SPREAD) % 360) + 360) % 360) / 360;
      const q = lightness < 0.5 ? lightness * (1 + saturation) : lightness + saturation - lightness * saturation;
      const p = 2 * lightness - q;
      r = channel(p, q, hue + 1 / 3);
      g = channel(p, q, hue);
      b = channel(p, q, hue - 1 / 3);
    }
    pixels[index] = red * (1 - share) + r * 255 * share;
    pixels[index + 1] = green * (1 - share) + g * 255 * share;
    pixels[index + 2] = blue * (1 - share) + b * 255 * share;
  }
}
