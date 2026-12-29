import { test } from 'node:test';
import assert from 'node:assert/strict';
import { STATION_KINDS } from './aiAgent/types';
import { falseOrderLine, knownMistakeLines, translationMistakeLines } from './knownMistakes';

test('every place and kind gets the mistakes that fit it and no others', () => {
  const everything = knownMistakeLines({ place: 'activity', kinds: STATION_KINDS, language: 'he', withLesson: true });
  assert.equal(new Set(everything).size, everything.length);
  for (const kind of STATION_KINDS) {
    const lines = knownMistakeLines({ place: 'package', kinds: [kind], language: 'en' });
    assert.ok(lines.length > 1 && lines.length < everything.length, kind);
    assert.ok(lines.every((line) => everything.includes(line)), kind);
  }
  assert.ok(!knownMistakeLines({ place: 'activity', kinds: ['riddle'], language: 'en' }).join().includes('Hebrew that'));
});

test('the rule about a false order comes only with an ordering station, with the way to report it', () => {
  assert.deepEqual(falseOrderLine(['trivia', 'riddle'], 'Report it.'), []);
  assert.match(falseOrderLine(['trivia', 'order'], 'Report it.')[0], /false order[\s\S]*Report it\.$/);
});

test('the rules about riddles reach the check of a translation only when it has a riddle', () => {
  assert.ok(translationMistakeLines(true).length > translationMistakeLines(false).length);
  assert.doesNotMatch(translationMistakeLines(false).join(), /riddle/i);
});
