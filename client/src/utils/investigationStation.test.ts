import assert from 'node:assert/strict';
import test from 'node:test';
import { investigationResult, investigationSettings, sampleInvestigation } from './investigationStation';
import { validInvestigation } from '../../../server/src/utils/shared/investigationRules';

test('new investigations are unbranded and legacy stations retain their sample and overrides', () => {
  const fresh = investigationSettings();
  assert.equal(fresh.packageUrl, '');
  assert.equal(fresh.title, '');
  assert.equal(validInvestigation(fresh), false);
  const legacy = investigationSettings({ title: 'Old title', instructions: '', points: 0 }, true);
  assert.equal(legacy.title, 'Old title');
  assert.equal(legacy.instructions, sampleInvestigation().instructions);
  assert.equal(legacy.rounds.length, 4);
  assert.equal(legacy.points, 0);
  assert.equal(validInvestigation(legacy), true);
});

test('custom floors validate options and require a correct answer per floor before awarding points', () => {
  const row = { question: 'Capital of France?', options: ['Rome', 'Paris'], correct: 1 };
  const config = investigationSettings({ points: 73, rounds: [row, { ...row, options: ['Paris', 'Rome', 'Berlin'], correct: 0 }] });
  assert.equal(validInvestigation(config), true);
  for (const patch of [{ correct: 2 }, { options: ['Rome', ' Rome '] }, { question: ' ' }]) {
    assert.equal(validInvestigation({ ...config, rounds: [{ ...config.rounds[0], ...patch }] }), false);
  }
  const attempts = [{ index: 0, answer: 0, timeSpentMs: 50 }, { index: 0, answer: 1, timeSpentMs: 90 }, { index: 1, answer: 0, timeSpentMs: 200 }];
  assert.equal(investigationResult(config, 500, attempts.slice(0, 2)), null);
  assert.equal(investigationResult(config, 500, attempts.slice(2)), null);
  const result = investigationResult(config, 500, attempts);
  assert.equal(result?.score, 73);
  assert.deepEqual(result?.questionAnswers?.map(a => a.pointsEarned), [0, 0, 73]);
});
