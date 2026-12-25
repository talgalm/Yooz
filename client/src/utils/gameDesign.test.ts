import test from 'node:test';
import assert from 'node:assert/strict';
import {
  backgroundCss,
  compactGameDesign,
  defaultPreviewBackdrop,
  gameDesignSourceOf,
  gameDesignToSave,
  withActivityGameDesign,
  isDesignableGameType,
  hexToRgba,
  parseGameDesign,
  resolveGameDesign,
  shadeHex,
} from './gameDesign';

test('a game without a design keeps today\'s look: no backdrop, no css variables', () => {
  assert.deepEqual(resolveGameDesign(parseGameDesign(undefined)), { backdrop: null, cssVars: {} });
  assert.deepEqual(resolveGameDesign(parseGameDesign({ background: { kind: 'default' } })), { backdrop: null, cssVars: {} });
});

test('parsing drops anything malformed instead of breaking the game', () => {
  const design = parseGameDesign({
    background: { kind: 'gradient', from: '#000000' },
    textColor: 'red',
    titleFont: 'secularOne',
    cardColor: '#12345',
  });
  assert.deepEqual(design, {});
  assert.deepEqual(resolveGameDesign(parseGameDesign({ titleFont: 'secularOne' })).cssVars, {});
  assert.equal(compactGameDesign(design), undefined);
});

test('an image overlay is clamped and turned into a tint layer above the picture', () => {
  const design = parseGameDesign({ background: { kind: 'image', url: ' https://cdn/x.png ', overlay: -3 } });
  assert.deepEqual(design.background, { kind: 'image', url: 'https://cdn/x.png', overlay: -0.8 });
  assert.equal(
    backgroundCss(design.background),
    'linear-gradient(rgba(0, 0, 0, 0.8), rgba(0, 0, 0, 0.8)), url("https://cdn/x.png") center center / cover no-repeat #2d1b4e',
  );
  assert.equal(backgroundCss({ kind: 'image', url: 'a.png', overlay: 0.25 })?.startsWith('linear-gradient(rgba(255, 255, 255, 0.25)'), true);
  assert.equal(backgroundCss({ kind: 'image', url: 'a.png' }), 'url("a.png") center center / cover no-repeat #2d1b4e');
});

test('a solid colour background is the colour itself', () => {
  assert.equal(resolveGameDesign({ background: { kind: 'color', color: '#101820' } }).backdrop, '#101820');
});

test('one card colour drives the ink, the border, the soft tints and the accent badge', () => {
  const { cssVars } = resolveGameDesign({ cardColor: '#336699' });
  assert.equal(cssVars['--game-card-ink'], '#336699');
  assert.equal(cssVars['--game-card-ink-soft'], 'rgba(51, 102, 153, 0.8)');
  assert.equal(cssVars['--game-card-divider'], 'rgba(51, 102, 153, 0.18)');
  assert.equal(cssVars['--game-accent-fill'], '#336699');
  assert.equal(cssVars['--game-accent-border'], shadeHex('#336699', -0.4));
});

test('dark text on the background gets a light outline so it stays readable', () => {
  assert.equal(resolveGameDesign({ textColor: '#111111' }).cssVars['--game-title-stroke'], 'rgba(255, 255, 255, 0.85)');
  assert.equal(resolveGameDesign({ textColor: '#ffee88' }).cssVars['--game-title-stroke'], 'rgba(0, 0, 0, 0.55)');
});

test('colour helpers', () => {
  assert.equal(hexToRgba('#ff0080', 0.5), 'rgba(255, 0, 128, 0.5)');
  assert.equal(shadeHex('#808080', -1), '#000000');
  assert.equal(shadeHex('#808080', 1), '#ffffff');
});

test('true/false, order and trivia are designable; the preview starts from each game\'s own backdrop', () => {
  assert.ok(['trueFalse', 'order', 'trivia'].every(isDesignableGameType));
  assert.equal(isDesignableGameType('puzzle'), false);
  assert.match(defaultPreviewBackdrop('order'), /^#5e7f4a url\('\/images\/order-bg\.webp'\)/);
  assert.match(defaultPreviewBackdrop('puzzle'), /puzzle-rest-bg\.png/);
  assert.match(defaultPreviewBackdrop('trivia'), /^#a8c76a /);
  assert.match(defaultPreviewBackdrop('trueFalse'), /^#2d1b4e /);
  assert.equal(defaultPreviewBackdrop(undefined), defaultPreviewBackdrop('trueFalse'));
});

test('a game either follows the activity design or keeps its own, which wins even when empty', () => {
  const activity = { cardColor: '#aa0000' };
  assert.equal(gameDesignSourceOf(undefined), 'activity');
  assert.equal(gameDesignSourceOf({}), 'custom');
  assert.deepEqual(gameDesignToSave('custom', {}), {});
  assert.equal(gameDesignToSave('activity', { cardColor: '#000000' }), undefined);
  assert.deepEqual(withActivityGameDesign({ rounds: 1 }, activity), { rounds: 1, design: activity });
  assert.deepEqual(withActivityGameDesign({ design: {} }, activity), { design: {} });
  assert.deepEqual(withActivityGameDesign({ rounds: 1 }, {}), { rounds: 1 });
});
