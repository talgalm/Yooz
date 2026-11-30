import { test } from 'node:test';
import assert from 'node:assert/strict';
import { docxSections, kindFromFileName, linesFromItems, orderLine, slideText, tidySpacing } from './extraction';
import { chunkSections, wordCount } from './chunking';

test('a Hebrew PDF line laid out right to left comes back in reading order', () => {
  const visual = [
    { str: 'במסמך', x: 10 },
    { str: 'מה', x: 60 },
    { str: '.', x: 90 },
    { str: '1', x: 95 },
  ];
  assert.equal(orderLine(visual), '1. מה במסמך');
});

test('English words inside a Hebrew line keep their own order', () => {
  const visual = [
    { str: 'בבטחה', x: 0 },
    { str: 'Vector', x: 30 },
    { str: 'Search', x: 60 },
    { str: 'עם', x: 100 },
    { str: 'עבודה', x: 130 },
  ];
  assert.equal(orderLine(visual), 'עבודה עם Vector Search בבטחה');
});

test('brackets stored mirrored in a Hebrew line are flipped back', () => {
  const visual = [
    { str: '(', x: 0 },
    { str: 'סעיף', x: 10 },
    { str: ')', x: 40 },
    { str: 'מתוך', x: 60 },
  ];
  assert.equal(orderLine(visual), 'מתוך (סעיף)');
});

test('an English line stays left to right', () => {
  assert.equal(orderLine([{ str: 'world', x: 50 }, { str: 'hello', x: 0 }]), 'hello world');
});

test('lines are grouped by height and read top to bottom', () => {
  const lines = linesFromItems([
    { str: 'שנייה', transform: [1, 0, 0, 1, 10, 100] },
    { str: 'ראשונה', transform: [1, 0, 0, 1, 10, 200] },
    { str: 'שורה', transform: [1, 0, 0, 1, 80, 201] },
  ]);
  assert.deepEqual(lines, ['שורה ראשונה', 'שנייה']);
});

test('spaces before punctuation are removed', () => {
  assert.equal(tidySpacing('פיצ \' רים , יחד .'), "פיצ'רים, יחד.");
});

test('Word headings start new sections and entities are decoded', () => {
  const xml = '<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>נוהל</w:t></w:r></w:p>'
    + '<w:p><w:r><w:t xml:space="preserve">שורה &amp; </w:t></w:r><w:r><w:t>ראשונה</w:t></w:r></w:p>'
    + '<w:p><w:r><w:t>שנייה</w:t></w:r></w:p>';
  assert.deepEqual(docxSections(xml), [{ page: null, heading: 'נוהל', text: 'שורה & ראשונה\nשנייה' }]);
});

test('slide text keeps one line per paragraph', () => {
  assert.equal(slideText('<a:p><a:r><a:t>כותרת</a:t></a:r></a:p><a:p><a:r><a:t>שורה</a:t></a:r></a:p>'), 'כותרת\nשורה');
});

test('file kinds come from the extension', () => {
  assert.equal(kindFromFileName('Procedure.PDF'), 'pdf');
  assert.equal(kindFromFileName('a.pptx'), 'pptx');
  assert.equal(kindFromFileName('notes.txt'), 'text');
  assert.equal(kindFromFileName('scan.jpg'), null);
});

test('chunks hold about the set number of words, overlap, and keep the page they start on', () => {
  const text = (n: number, prefix: string) => Array.from({ length: n }, (_, i) => `${prefix}${i}`).join(' ');
  const chunks = chunkSections([{ page: 1, heading: '', text: text(15, 'a') }, { page: 2, heading: '', text: text(10, 'b') }], 10, 2);
  assert.deepEqual(chunks.map((c) => wordCount(c.text)), [10, 10, 9]);
  assert.deepEqual(chunks.map((c) => c.page), [1, 1, 2]);
  assert.ok(chunks[1].text.startsWith('a8 a9'));
});

test('a new heading starts a new chunk and short tails are not lost', () => {
  const chunks = chunkSections([
    { page: null, heading: 'א', text: 'one two three' },
    { page: null, heading: 'ב', text: 'four five' },
  ], 10, 2);
  assert.deepEqual(chunks.map((c) => [c.heading, c.text]), [['א', 'one two three'], ['ב', 'four five']]);
});
