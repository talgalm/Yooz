import { test } from 'node:test';
import assert from 'node:assert';
import { sanitizeGameDesign, withActivityGameDesign } from './gameDesign';

const activityDesign = { background: { kind: 'color' as const, color: '#123456' }, cardColor: '#aa0000' };

test('an activity design keeps only valid fields, and nothing valid means no design', () => {
  assert.deepStrictEqual(
    sanitizeGameDesign({ background: { kind: 'image', url: ' https://cdn/x.jpg ', overlay: 5 }, textColor: 'red', cardColor: '#00ff00', titleFont: 'secularOne' }),
    { background: { kind: 'image', url: 'https://cdn/x.jpg', overlay: 0.8 }, cardColor: '#00ff00' },
  );
  assert.strictEqual(sanitizeGameDesign({ background: { kind: 'default' }, textColor: '#12' }), undefined);
  assert.strictEqual(sanitizeGameDesign(null), undefined);
  assert.strictEqual(sanitizeGameDesign([]), undefined);
});

test('a game left on the default follows the activity design', () => {
  assert.deepStrictEqual(withActivityGameDesign({ rounds: [] }, activityDesign), { rounds: [], design: activityDesign });
});

test('a game with its own design wins over the activity, even an empty one', () => {
  const custom = { design: { cardColor: '#000000' } };
  assert.strictEqual(withActivityGameDesign(custom, activityDesign), custom);
  const builtInLook = { design: {} };
  assert.strictEqual(withActivityGameDesign(builtInLook, activityDesign), builtInLook);
});

test('an activity without a design leaves every game as it is', () => {
  const settings = { rounds: [] };
  assert.strictEqual(withActivityGameDesign(settings, undefined), settings);
});
