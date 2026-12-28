import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PALETTE, activityPalette, themedVariables } from './activityPalette';
import { activityThemeOf, paletteOfActivity, parseActivityTheme, rememberActivityTheme } from './activityTheme';

test('an activity nobody opened yet has no known colours', () => {
  assert.equal(activityThemeOf('newone'), null);
  assert.equal(paletteOfActivity('newone'), null);
  assert.equal(paletteOfActivity(null), null);
});

test('the remembered theme belongs to its own activity only', () => {
  rememberActivityTheme('arch47', 'case47');
  assert.deepEqual(paletteOfActivity('arch47'), activityPalette('case47'));
  assert.equal(paletteOfActivity('other1'), null);
});

test('an activity without a theme is known, and stays purple', () => {
  rememberActivityTheme('plain1');
  assert.equal(paletteOfActivity('plain1'), DEFAULT_PALETTE);
  assert.deepEqual(themedVariables(DEFAULT_PALETTE), {});
});

test('a custom colour is remembered, and a changed theme replaces the old one', () => {
  rememberActivityTheme('custom', '66aa', '#0f766e');
  assert.deepEqual(paletteOfActivity('custom'), activityPalette('66aa', { mainColor: '#0f766e' }));
  rememberActivityTheme('custom', 'ocean');
  assert.deepEqual(paletteOfActivity('custom'), activityPalette('ocean'));
});

test('a broken saved value is ignored', () => {
  assert.equal(parseActivityTheme(null), null);
  assert.equal(parseActivityTheme('{oops'), null);
  assert.equal(parseActivityTheme('{"theme":"ocean"}'), null);
  assert.deepEqual(parseActivityTheme('{"code":"a","theme":7,"mainColor":"#123456"}'), { code: 'a', mainColor: '#123456' });
});
