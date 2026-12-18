import { test } from 'node:test';
import assert from 'node:assert/strict';
import { allPages, pageGroups, pagesAsked, sectionsFromTranscript } from './pdfTranscription';

test('a PDF without text is read ten pages per call', () => {
  assert.deepEqual(pageGroups(allPages(23)).map((group) => [group[0], group[group.length - 1]]), [[1, 10], [11, 20], [21, 23]]);
  assert.deepEqual(pageGroups(allPages(10)).length, 1);
  assert.deepEqual(pageGroups(allPages(0)), []);
});

test('only the scanned pages of a mixed PDF are asked for, by range or by list', () => {
  assert.deepEqual(pageGroups([2, 3, 4, 9, 30], 3), [[2, 3, 4], [9, 30]]);
  assert.equal(pagesAsked([11, 12, 13]), 'pages 11 to 13');
  assert.equal(pagesAsked([2, 5, 9]), 'pages 2, 5, 9');
  assert.equal(pagesAsked([7]), 'page 7');
});

test('the pages read back keep their numbers, inside the asked pages, once each and never empty', () => {
  const text = JSON.stringify({ pages: [{ page: 12, text: ' שלום ' }, { page: 11, text: 'first' }, { page: 12, text: 'again' }, { page: 13, text: '   ' }, { page: 30, text: 'outside' }, { page: 'x', text: 'bad' }] });
  assert.deepEqual(sectionsFromTranscript(text, allPages(20).slice(10)), [
    { page: 12, heading: '', text: 'שלום' },
    { page: 11, heading: '', text: 'first' },
  ]);
  assert.deepEqual(sectionsFromTranscript(text, [12]), [{ page: 12, heading: '', text: 'שלום' }]);
  assert.deepEqual(sectionsFromTranscript('{"pages": [{"page": 1, "text": "cut of', allPages(10)), []);
  assert.deepEqual(sectionsFromTranscript('{"other": true}', allPages(10)), []);
});
