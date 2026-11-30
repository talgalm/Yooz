import test from 'node:test';
import assert from 'node:assert/strict';
import { collectText, highlightPassage, splitSentences } from './sourceHighlight.js';

const PASSAGE = '7.1 עובד שעד לאירוע חריג יפסיק את העבודה. 7.2 כל אירוע של כמעט-תאונה ידווח למנהל העבודה באותו יום. 7.3 מנהל העבודה ירשום את האירוע ביומן.';

test('splits a passage into sentences', () => {
  assert.equal(splitSentences(PASSAGE).length, 3);
  assert.deepEqual(splitSentences('first line\nsecond line'), ['first line', 'second line']);
  assert.deepEqual(splitSentences('1. Working at height. Wear a harness.'), ['1. Working at height.', 'Wear a harness.']);
});

test('highlights the sentence that shares the most words with the station', () => {
  const result = highlightPassage(PASSAGE, 'מתי מדווחים למנהל העבודה על כמעט-תאונה? באותו יום');
  assert.match(result.match ?? '', /^כל אירוע/);
  assert.equal(result.section, '7.2');
  assert.equal(result.before.length, 1);
  assert.equal(result.after.length, 1);
});

test('matches a Hebrew word with or without a one-letter prefix', () => {
  const result = highlightPassage('הציוד נבדק כל בוקר. רתמה נבדקת לפני כל עלייה לגובה.', 'בודקים את הרתמה');
  assert.match(result.match ?? '', /^רתמה/);
});

test('keeps a heading and its section number out of the marked sentence', () => {
  const result = highlightPassage('נוהל עבודה בגובה באתר בנייה 1. הגדרה עבודה בגובה היא כל עבודה מעל 2 מטרים.', 'מה זו עבודה בגובה מעל 2 מטרים');
  assert.equal(result.match, 'הגדרה עבודה בגובה היא כל עבודה מעל 2 מטרים.');
  assert.equal(result.section, '1');
  assert.deepEqual(result.before, ['נוהל עבודה בגובה באתר בנייה']);
});

test('returns the passage unmarked when nothing matches', () => {
  const result = highlightPassage(PASSAGE, 'something unrelated');
  assert.equal(result.match, null);
  assert.equal(result.after.length, 3);
});

test('collects station text without source ids', () => {
  const text = collectText({ questions: [{ text: 'שאלה', answers: ['א', 'ב'], sourceIds: ['b1'] }] });
  assert.ok(text.includes('שאלה'));
  assert.ok(!text.includes('b1'));
});
