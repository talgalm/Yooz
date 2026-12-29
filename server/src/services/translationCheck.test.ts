import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES } from '../utils/languages';
import { riddlesOf, translationCheckPrompt, translationFixes } from './translationCheck';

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

test('the texts of a riddle are found without its answer, and other stations are left out', () => {
  const stations = [
    { type: 'riddle', name: 'החידה', description: '', settings: { riddle: 'מה תומך בתקרה?', hints: ['מחזיק את היציקה'], answer: 'סלמנדרות', successMessage: 'נכון, סלמנדרות', image: 'https://a.b/תמונה.png' } },
    { type: 'riddle', name: 'בלי תשובה', settings: { riddle: 'מה זה?' } },
    { type: 'riddle' },
    { type: 'text', name: 'טקסט', settings: { answer: 'לא חידה' } },
  ];
  assert.deepEqual(riddlesOf(stations), [{ answer: 'סלמנדרות', texts: ['החידה', 'מה תומך בתקרה?', 'מחזיק את היציקה'] }]);
});

test('the check sees the answer of a riddle beside its texts, and which text gives it away only in the translation', () => {
  const riddle = { source: 'רתמה', translated: 'Safety harness' };
  const prompt = translationCheckPrompt([
    { source: 'אני שומרת עליך בגובה', translated: 'I am the safety harness that keeps you', riddle },
    { source: 'מילה אחת', translated: 'One word', riddle },
    { source: 'הרתמה שלכם', translated: 'Your safety harness', riddle },
    ...translations,
  ], 'en');
  assert.match(prompt, /EN: I am the safety harness that keeps you\n {3}RIDDLE ANSWER: Safety harness \(2 words\) - this text gives it away, reword it\n/);
  assert.match(prompt, /EN: One word\n {3}RIDDLE ANSWER: Safety harness \(2 words\)\n/);
  assert.match(prompt, /EN: Your safety harness\n {3}RIDDLE ANSWER: Safety harness \(2 words\)\n/);
  assert.match(prompt, /counts the words or letters of the answer/);
  const plain = translationCheckPrompt(translations, 'en');
  assert.match(plain, /A safety harness is not a saddle/);
  assert.doesNotMatch(plain, /riddle that|RIDDLE ANSWER/);
});
