import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pageRanges, sectionsFromTranscript } from './pdfTranscription';

test('a PDF without text is read ten pages per call', () => {
  assert.deepEqual(pageRanges(23), [[1, 10], [11, 20], [21, 23]]);
  assert.deepEqual(pageRanges(10), [[1, 10]]);
  assert.deepEqual(pageRanges(0), []);
});

test('the pages read back keep their numbers, inside the asked range, once each and never empty', () => {
  const text = JSON.stringify({ pages: [{ page: 12, text: ' שלום ' }, { page: 11, text: 'first' }, { page: 12, text: 'again' }, { page: 13, text: '   ' }, { page: 30, text: 'outside' }, { page: 'x', text: 'bad' }] });
  assert.deepEqual(sectionsFromTranscript(text, 11, 20), [
    { page: 12, heading: '', text: 'שלום' },
    { page: 11, heading: '', text: 'first' },
  ]);
  assert.deepEqual(sectionsFromTranscript('{"pages": [{"page": 1, "text": "cut of', 1, 10), []);
  assert.deepEqual(sectionsFromTranscript('{"other": true}', 1, 10), []);
});
