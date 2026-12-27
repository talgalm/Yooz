import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES } from '../utils/languages';
import { translationCheckPrompt, translationFixes } from './translationCheck';

const translations = [
  { source: 'אסור להיכנס בלי קסדה.', translated: 'You may enter without a helmet.' },
  { source: 'תחנת הסיום', translated: 'The final station' },
];

test('the check of a translation names the language and lists every text beside its source', () => {
  for (const { code, name } of LANGUAGES.filter((language) => language.code !== 'he')) {
    const prompt = translationCheckPrompt(translations, code);
    assert.ok(prompt.includes(`from Hebrew into ${name}`), code);
    assert.ok(prompt.includes(`2. HE: תחנת הסיום\n   ${code.toUpperCase()}: The final station`), code);
  }
});

test('a fix replaces only the text of its own item, and an unusable one leaves the translation as it was', () => {
  const fixes = [
    { n: 1, problem: 'lost negation', text: `No entry without a helmet ${String.fromCharCode(0x2014)} ever.` },
    { n: 2, problem: 'none', text: 'The final station' },
    { n: 2, problem: 'x', text: '   ' },
    { n: 3, problem: 'x', text: 'a third item' },
    { n: 0, problem: 'x', text: 'nothing' },
    { problem: 'x' },
    null,
  ];
  assert.deepEqual(translationFixes(translations, { fixes }), [{ ...translations[0], corrected: 'No entry without a helmet - ever.' }]);
  for (const answer of [null, 'sorry', {}, { fixes: 'none' }, { fixes: [] }]) assert.deepEqual(translationFixes(translations, answer), []);
});
