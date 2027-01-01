import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hexTone } from './recolour';
import { newLookDesign, newLookSwatches, roomBackdrop, stageDesign } from './newLookColors';

const colour = (color: string) => ({ background: { kind: 'color', color } }) as const;
const picture = { background: { kind: 'image', url: '/yeruham.jpg' } } as const;

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const value = parseInt(hex.slice(at, at + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

const contrastWithWhite = (hex: string) => 1.05 / (luminance(hex) + 0.05);

test('without a chosen colour the new look stays exactly as it was', () => {
  assert.deepEqual(newLookDesign({}), { backdrop: null, cssVars: {} });
  assert.deepEqual(stageDesign({}), { backdrop: null, cssVars: {}, floorColor: null });
  assert.equal(roomBackdrop(), 'radial-gradient(ellipse at 48% 35%, #67c0bc, #227d89 65%, #115362)');
  assert.deepEqual(newLookSwatches({}), { textColor: '#16324b', cardColor: '#146e79' });
});

test('one colour replaces the teal of the room, the buttons, the text and the board', () => {
  const { backdrop, cssVars } = newLookDesign(colour('#7a2f8f'));
  const chosen = hexTone('#7a2f8f')!.hue;
  assert.match(backdrop ?? '', /#7a2f8f 65%/);
  for (const part of ['--game-accent-fill', '--game-ink', '--game-board', '--game-meter', '--game-metal', '--game-glow'] as const) {
    assert.ok(Math.abs(hexTone(cssVars[part])!.hue - chosen) < 4, part);
  }
});

test('white text stays readable on the buttons and the board in every colour', () => {
  for (const color of ['#ffc814', '#ffffff', '#00ff66', '#f3e3ee', '#000000', '#ff0000', '#00e5ff', '#9acd32']) {
    const { cssVars } = newLookDesign(colour(color));
    assert.equal(cssVars['--game-button-text'], '#ffffff', color);
    assert.ok(contrastWithWhite(cssVars['--game-accent-fill']) >= 4, `button ${color}`);
    assert.ok(contrastWithWhite(cssVars['--game-board']) >= 4.5, `board ${color}`);
    assert.ok(contrastWithWhite(cssVars['--game-ink']) >= 7, `ink ${color}`);
    assert.ok(contrastWithWhite(stageDesign(colour(color)).cssVars['--game-stage-box-mid']) >= 4, `stage ${color}`);
  }
});

test('separate button and text colours win over the chosen colour', () => {
  const { cssVars } = newLookDesign({ ...colour('#b3261e'), cardColor: '#f2c230', textColor: '#fff4d6' });
  assert.equal(cssVars['--game-accent-fill'], '#f2c230');
  assert.notEqual(cssVars['--game-button-text'], '#ffffff');
  assert.equal(cssVars['--game-text'], '#fff4d6');
  assert.ok(contrastWithWhite(cssVars['--game-paper']) >= 7);
});

test('over a picture only a chosen button colour moves the rest', () => {
  assert.equal(newLookDesign(picture).cssVars['--game-board'], undefined);
  assert.equal(stageDesign(picture).floorColor, null);
  const { backdrop, cssVars } = newLookDesign({ ...picture, cardColor: '#1d8a4a' });
  assert.match(backdrop ?? '', /yeruham\.jpg/);
  assert.ok(Math.abs(hexTone(cssVars['--game-board'])!.hue - hexTone('#1d8a4a')!.hue) < 4);
});

test('the trivia stage takes the background colour and its boxes take the button colour', () => {
  const { backdrop, cssVars, floorColor } = stageDesign({ ...colour('#7f1d1d'), cardColor: '#1d8a4a' });
  assert.equal(backdrop, null);
  assert.equal(floorColor, '#7f1d1d');
  assert.ok(Math.abs(hexTone(cssVars['--game-stage-floor'])!.hue - hexTone('#7f1d1d')!.hue) < 4);
  assert.ok(Math.abs(hexTone(cssVars['--game-stage-box'])!.hue - hexTone('#1d8a4a')!.hue) < 4);
  const boxesOnly = stageDesign({ cardColor: '#1d8a4a' });
  assert.equal(boxesOnly.cssVars['--game-stage-floor'], undefined);
  assert.ok(boxesOnly.cssVars['--game-stage-box']);
});
