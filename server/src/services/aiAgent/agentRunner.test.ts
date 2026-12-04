import { test } from 'node:test';
import assert from 'node:assert/strict';
import { withExtraEvidence } from './agentRunner';

test('a rewrite instruction adds the passages it found to the station, without repeating the ones it had', () => {
  const planned = { kind: 'text' as const, title: 'מהי עבודה בגובה?', teaches: '', topic: 'הגדרה', evidenceIds: ['P1'] };
  assert.deepEqual(withExtraEvidence(planned, ['P7', 'P1', 'P9']).evidenceIds, ['P1', 'P7', 'P9']);
  assert.equal(withExtraEvidence(planned, ['P1']), planned);
  assert.equal(withExtraEvidence(planned, []), planned);
});
