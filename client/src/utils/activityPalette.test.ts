import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PALETTE, activityPalette, type ActivityPalette } from './activityPalette';
import { contrast } from './themeFromActivity';

const BUILT_IN_THEMES = ['case47', 'ocean', 'desert', 'office'];
const CUSTOM_COLOURS = ['#0B5CAD', '#FFD23F', '#E5484D', '#2EC4B6', '#111111', '#F5F5F5', '#8fb247'];

function assertReadable(palette: ActivityPalette, label: string) {
  assert.ok(contrast('#ffffff', palette.pageTop) >= 4.5, `${label}: white text on the page`);
  assert.ok(contrast(palette.accentInk, palette.accent) >= 4.5, `${label}: text on the accent`);
  assert.ok(contrast(palette.accentDeep, '#ffffff') >= 4.5, `${label}: deep text on white cards`);
  assert.ok(contrast(palette.accentDeep, palette.star) >= 3, `${label}: score on the star badge`);
  assert.ok(contrast(palette.frameTitle, palette.frame) >= 4.5, `${label}: popup title on its frame`);
  assert.ok(contrast(palette.paperInk, palette.paper) >= 4.5, `${label}: popup text on its paper`);
  assert.ok(contrast(palette.frame, palette.paper) >= 4.5, `${label}: popup headings on its paper`);
  assert.ok(contrast(palette.paperInk, palette.note) >= 4.5, `${label}: text on a tinted note`);
  assert.ok(contrast(palette.accentDeep, palette.paper) >= 4.5, `${label}: help options on their paper`);
  assert.ok(contrast(palette.accentDeep, palette.note) >= 4.5, `${label}: help placeholder on its field`);
}

test('no theme, the default park theme and Ganei Yehoshua keep today\'s purple', () => {
  assert.deepEqual(activityPalette(), DEFAULT_PALETTE);
  assert.deepEqual(activityPalette(''), DEFAULT_PALETTE);
  assert.deepEqual(activityPalette('ganei-yehoshua'), DEFAULT_PALETTE);
  assert.deepEqual(activityPalette('no-such-theme'), DEFAULT_PALETTE);
});

test('every built-in theme gets its own readable colours', () => {
  for (const theme of BUILT_IN_THEMES) {
    const palette = activityPalette(theme);
    assert.notEqual(palette.frame, DEFAULT_PALETTE.frame, theme);
    assert.notEqual(palette.pageTop, DEFAULT_PALETTE.pageTop, theme);
    assertReadable(palette, theme);
  }
});

test('a custom theme colour wins over the built-in theme and stays readable', () => {
  for (const mainColor of CUSTOM_COLOURS) {
    const palette = activityPalette('case47', { mainColor });
    assert.notEqual(palette.frame, activityPalette('case47').frame, mainColor);
    assertReadable(palette, mainColor);
  }
});

test('a custom theme without a usable colour falls back to the theme', () => {
  assert.deepEqual(activityPalette('ocean', { mainColor: '' }), activityPalette('ocean'));
  assert.deepEqual(activityPalette('ocean', { mainColor: 'nope' }), activityPalette('ocean'));
  assert.deepEqual(activityPalette('', { mainColor: '#721ba0' }), DEFAULT_PALETTE);
});
