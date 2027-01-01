import test from 'node:test';
import assert from 'node:assert/strict';
import { jigsawConfig } from '../components/games/PuzzleGame/jigsaw';
import { embeddedDesignToSave, embeddedDesignVars } from './embeddedGameDesign';
import { investigationForPlayer, investigationSettings, investigationToSave, sampleInvestigation } from './investigationStation';
import { withActivityGameDesign } from './gameDesign';

const activity = { background: { kind: 'color' as const, color: '#223344' }, textColor: '#ffffff' };
const custom = { background: { kind: 'image' as const, url: '/art.jpg', overlay: -0.4 }, cardColor: '#113344' };

test('archive artwork survives activity styling and editing legacy stations', () => {
  const oldPuzzle = withActivityGameDesign({ jigsawTheme: 'case47' }, activity);
  const puzzle = jigsawConfig('Archive', oldPuzzle);
  assert.equal(puzzle.caseTheme, true);
  assert.equal(puzzle.designVars, null);
  const legacy = investigationSettings({}, true);
  const oldStation = investigationSettings({ rounds: legacy.rounds });
  for (const station of [legacy, sampleInvestigation(), oldStation]) {
    const saved = investigationToSave(station);
    assert.equal(saved.investigationTheme, 'case47');
    assert.deepEqual(withActivityGameDesign(saved, activity).design, {});
    assert.equal(embeddedDesignVars(saved.investigationTheme, activity), null);
  }
});

test('switching back to activity removes overrides for both games', () => {
  const station = investigationToSave({ ...investigationSettings(), design: custom });
  const puzzle = { jigsawTheme: 'activity', design: embeddedDesignToSave('activity', custom) };
  for (const item of [station, puzzle]) {
    assert.equal(item.design, undefined);
    const inherited = withActivityGameDesign(item, activity);
    const vars = item === puzzle ? jigsawConfig('Test', inherited).designVars
      : embeddedDesignVars(station.investigationTheme, investigationSettings(inherited).design);
    assert.match(vars?.['--game-backdrop'] ?? '', /^radial-gradient\(.*#223344 65%/);
    assert.equal(vars?.['--game-text'], '#ffffff');
  }
});

test('custom styles round trip without merging the activity, and general ignores all overrides', () => {
  const station = investigationToSave({ ...sampleInvestigation(), investigationTheme: 'custom', design: custom });
  const saved = investigationSettings(withActivityGameDesign(station, activity));
  assert.deepEqual(saved.design, custom);
  assert.equal(investigationForPlayer(station).packageUrl, '');
  assert.equal(investigationForPlayer({ ...station, investigationTheme: 'case47' }).packageUrl, sampleInvestigation().packageUrl);
  assert.equal(investigationForPlayer({ ...station, packageUrl: '/my.png' }).packageUrl, '/my.png');
  const vars = jigsawConfig('Puzzle', { jigsawTheme: 'custom', design: custom }).designVars;
  assert.deepEqual(embeddedDesignVars(saved.investigationTheme, saved.design), vars);
  assert.match(vars?.['--game-backdrop'] ?? '', /0\.4.*art\.jpg/);
  assert.equal(vars?.['--game-button-text'], '#ffffff');
  assert.equal(vars?.['--game-text'], undefined);
  assert.deepEqual(embeddedDesignToSave('neutral', custom), {});
  assert.deepEqual(embeddedDesignVars('neutral', activity), {});
  assert.deepEqual(embeddedDesignVars('custom', { cardColor: 'invalid' }), {});
});
