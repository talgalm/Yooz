import { test } from 'node:test';
import assert from 'node:assert/strict';
import { embeddedLook, embeddedThemeOf, gameLooksFor, gameLookToSave, lookOf, NEW_CHARACTER_LOOK, NEW_GAME_LOOK, savedGameLook, withLook } from './gameLook';

const teal = { background: { kind: 'color', color: '#0b3d3a' } } as const;

test('every game with versions offers the same five looks', () => {
  for (const type of ['order', 'trivia', 'trueFalse', 'puzzle']) {
    assert.deepEqual(gameLooksFor(type), ['classic', 'recolored', 'neutral', 'neutralRecolored', 'case47']);
  }
  assert.deepEqual(gameLooksFor('investigation'), ['neutral', 'neutralRecolored', 'case47']);
  assert.deepEqual(gameLooksFor('ballGame'), []);
});

test('a look survives saving and loading in every game', () => {
  for (const type of ['order', 'trivia', 'trueFalse', 'puzzle']) {
    for (const look of gameLooksFor(type)) {
      const choice = withLook({ ...NEW_GAME_LOOK, design: teal }, look);
      const saved = JSON.parse(JSON.stringify(gameLookToSave(type, choice)));
      assert.equal(lookOf(savedGameLook(type, saved)), look, `${type} ${look}`);
    }
  }
});

test('games saved before the versions existed stay classic', () => {
  assert.equal(lookOf(savedGameLook('order', {})), 'classic');
  assert.equal(lookOf(savedGameLook('puzzle', { gridCols: 3 })), 'classic');
  assert.equal(lookOf(savedGameLook('trueFalse', { design: teal })), 'recolored');
  assert.equal(lookOf(savedGameLook('trivia', { archiveMode: true })), 'case47');
});

test('own colours are saved only for the looks that use them', () => {
  const colored = { style: 'neutral', ownColors: true, design: teal } as const;
  assert.deepEqual(gameLookToSave('order', colored), { gameStyle: 'neutral', design: teal });
  assert.deepEqual(gameLookToSave('puzzle', colored), { puzzleVariant: 'jigsaw', jigsawTheme: 'custom', design: teal });
  assert.equal(gameLookToSave('order', withLook(colored, 'case47')).design, undefined);
  assert.equal(gameLookToSave('trueFalse', withLook(colored, 'classic')).design, undefined);
});

test('changing the look keeps the chosen colours for a way back', () => {
  const colored = withLook({ ...NEW_GAME_LOOK, design: teal }, 'recolored');
  assert.deepEqual(withLook(withLook(colored, 'case47'), 'recolored'), colored);
  const recoloured = withLook(colored, 'neutralRecolored');
  assert.deepEqual(recoloured, { style: 'neutral', ownColors: true, design: teal });
  assert.deepEqual(withLook(recoloured, 'neutral'), { style: 'neutral', ownColors: false, design: teal });
});

test('recolouring starts from a visible colour, not from the original one', () => {
  for (const look of ['recolored', 'neutralRecolored'] as const) {
    assert.equal(withLook(NEW_GAME_LOOK, look).design.background?.kind, 'color');
  }
  assert.deepEqual(withLook({ ...NEW_GAME_LOOK, design: teal }, 'recolored').design, teal);
});

test('trivia keeps its stage mode in step with the look', () => {
  assert.equal(gameLookToSave('trivia', withLook(NEW_GAME_LOOK, 'classic')).triviaMode, 'classic');
  assert.equal(gameLookToSave('trivia', NEW_GAME_LOOK).triviaMode, 'stage');
  assert.equal('triviaMode' in gameLookToSave('order', NEW_GAME_LOOK), false);
});

test('the general theme of jigsaws and investigations reads as own colours', () => {
  assert.equal(embeddedThemeOf(embeddedLook('neutral', undefined)), 'custom');
  assert.equal(embeddedThemeOf(embeddedLook('activity', undefined)), 'activity');
  assert.equal(embeddedThemeOf(embeddedLook('case47', teal)), 'case47');
});

test('a character station offers the regular look and case 47, and starts on the regular one', () => {
  assert.deepEqual(gameLooksFor('avatar'), ['classic', 'case47']);
  assert.equal(lookOf(NEW_CHARACTER_LOOK), 'classic');
  assert.equal(lookOf(savedGameLook('avatar', { characterName: 'x' })), 'classic');
  assert.deepEqual(gameLookToSave('avatar', withLook(NEW_CHARACTER_LOOK, 'case47')), { gameStyle: 'case47' });
  assert.equal(lookOf(savedGameLook('avatar', { gameStyle: 'case47' })), 'case47');
});
