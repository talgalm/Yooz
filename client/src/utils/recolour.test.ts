import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hexTone, recolourPixels, retoneHex, rgbTone, toneHex, toneOf, toneRgb } from './recolour';

function pixelsOf(...colours: [number, number, number, number][]): Uint8ClampedArray {
  return new Uint8ClampedArray(colours.flat());
}

test('a hex colour turns into hue, saturation and lightness', () => {
  assert.deepEqual(hexTone('#ff0000'), { hue: 0, saturation: 1, lightness: 0.5 });
  assert.equal(Math.round(hexTone('#0f766e')!.hue), 175);
  assert.equal(hexTone('teal'), null);
  assert.equal(hexTone('#fff'), null);
});

test('rgb survives a round trip through the tone', () => {
  for (const [r, g, b] of [[123, 45, 200], [10, 240, 90], [255, 255, 255], [0, 0, 0], [77, 77, 78]]) {
    const back = toneRgb(rgbTone(r, g, b)).map(Math.round);
    assert.deepEqual(back, [r, g, b]);
  }
});

test('the tone ignores pixels covered by the art', () => {
  const pixels = pixelsOf([120, 30, 180, 255], [0, 200, 0, 255]);
  const mask = pixelsOf([0, 0, 0, 0], [0, 0, 0, 255]);
  assert.equal(Math.round(toneOf(pixels, mask).hue), Math.round(rgbTone(120, 30, 180).hue));
});

test('the background takes the chosen hue and the art keeps its own colours', () => {
  const pixels = pixelsOf([120, 30, 180, 255], [90, 20, 140, 255], [0, 200, 0, 255], [0, 200, 0, 255]);
  const mask = pixelsOf([0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 255], [0, 0, 0, 128]);
  const target = hexTone('#0f766e')!;
  recolourPixels(pixels, target, mask);
  for (const start of [0, 4]) {
    const hue = rgbTone(pixels[start], pixels[start + 1], pixels[start + 2]).hue;
    assert.ok(Math.abs(hue - target.hue) < 12, `hue ${hue}`);
  }
  assert.deepEqual([...pixels.slice(8, 12)], [0, 200, 0, 255]);
  assert.notDeepEqual([...pixels.slice(12, 15)], [0, 200, 0]);
});

test('a light chosen colour lifts the whole scene and a dark one sinks it', () => {
  const scene = () => pixelsOf([120, 30, 180, 255], [60, 15, 90, 255]);
  const light = scene();
  const dark = scene();
  recolourPixels(light, hexTone('#f9c74f')!);
  recolourPixels(dark, hexTone('#0b1d2a')!);
  assert.ok(rgbTone(light[0], light[1], light[2]).lightness > rgbTone(dark[0], dark[1], dark[2]).lightness);
});

test('gold lights keep their colour while the blue around them turns', () => {
  const pixels = pixelsOf([255, 190, 60, 255], [20, 30, 160, 255]);
  const target = hexTone('#1d8a4a')!;
  recolourPixels(pixels, target, null, { reference: hexTone('#202b88')!, keepsGold: true });
  assert.deepEqual([...pixels.slice(0, 4)], [255, 190, 60, 255]);
  assert.ok(Math.abs(rgbTone(pixels[4], pixels[5], pixels[6]).hue - target.hue) < 12);
});

test('a single colour moves with its reference and keeps its transparency', () => {
  const blue = hexTone('#202b88')!;
  assert.equal(toneHex(hexTone('#146e79')!), '#146e79');
  assert.equal(retoneHex('#202b88', blue, blue), '#202b88');
  assert.equal(Math.round(hexTone(retoneHex('#202b88', blue, hexTone('#ff0000')!))!.hue), 0);
  assert.ok(retoneHex('#05023fc9', blue, hexTone('#1d8a4a')!).endsWith('c9'));
});
