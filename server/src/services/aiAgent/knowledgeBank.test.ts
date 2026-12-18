import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageList, spread, textParts, uniqueTopics } from './knowledgeBank';

test('a long document is cut into parts on line ends, and every character lands in one part', () => {
  const line = 'נוהל עבודה בגובה, סעיף שחוזר על עצמו.\n';
  const text = line.repeat(10_000);
  const parts = textParts(text, 80_000);
  assert.ok(parts.length >= 5);
  assert.ok(parts.every((part) => part.length <= 80_000));
  assert.ok(parts.slice(1).every((part) => part.startsWith('\n')));
  assert.equal(parts.join(''), text);
  assert.deepEqual(textParts('short', 80_000), ['short']);
  assert.equal(textParts('x'.repeat(250), 100).join(''), 'x'.repeat(250));
});

test('topics of a very long document come from parts spread over all of it, first and last included', () => {
  const indexes = Array.from({ length: 30 }, (_, i) => i);
  const picked = spread(indexes, 12);
  assert.equal(picked.length, 12);
  assert.equal(new Set(picked).size, 12);
  assert.equal(picked[0], 0);
  assert.equal(picked[11], 29);
  assert.deepEqual(spread([1, 2, 3], 12), [1, 2, 3]);
});

test('the same topic found in two parts is kept once', () => {
  assert.deepEqual(uniqueTopics(['עבודה בגובה', 'עבודה  בגובה', 'Fire Safety', 'fire safety', ' ', 'ציוד מגן']), ['עבודה בגובה', 'Fire Safety', 'ציוד מגן']);
});

test('pages that were not read are listed as short ranges', () => {
  assert.equal(pageList([121, 122, 123, 7, 9, 10, 10]), '7,9-10,121-123');
  assert.equal(pageList([]), '');
});
