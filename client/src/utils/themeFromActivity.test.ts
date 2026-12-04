import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_ACCENT, INK, contrast, themeFromActivity } from './themeFromActivity';

test('no theme, a broken colour or the YOOZ grape give the exact default tokens', () => {
  assert.deepEqual(themeFromActivity(null), DEFAULT_ACCENT);
  assert.deepEqual(themeFromActivity({ mainColor: 'nope' }), DEFAULT_ACCENT);
  assert.deepEqual(themeFromActivity({ mainColor: '#721ba0' }), DEFAULT_ACCENT);
});

test('a dark theme colour keeps white text and readable tints', () => {
  const tokens = themeFromActivity({ mainColor: '#0B5CAD' });
  assert.equal(tokens.accent, '#0B5CAD');
  assert.equal(tokens.accentInk, '#FFFFFF');
  assert.ok(contrast(tokens.accentTint, tokens.accent) >= 4.5);
  assert.ok(contrast(tokens.accentPress, '#FFFFFF') > contrast(tokens.accent, '#FFFFFF'));
  assert.ok(contrast(tokens.accentDeep, '#FFFFFF') > contrast(tokens.accentPress, '#FFFFFF'));
});

test('a light theme colour takes ink text, and a colour that fits neither is darkened', () => {
  const yellow = themeFromActivity({ mainColor: '#FFD23F' });
  assert.equal(yellow.accent, '#FFD23F');
  assert.equal(yellow.accentInk, INK);
  assert.ok(contrast(yellow.accentTint, yellow.accent) >= 4.5);
  const middle = themeFromActivity({ mainColor: '#E5484D' });
  assert.ok(contrast(middle.accent, middle.accentInk) >= 4.5);
});
