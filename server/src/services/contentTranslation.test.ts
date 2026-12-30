import test from 'node:test';
import assert from 'node:assert/strict';
import { collectProse, applyTranslations, cacheKey, translateInHalves, translateText, type BatchAnswer } from './contentTranslation';

test('Hebrew prose is collected, once per distinct sentence', () => {
  const payload = {
    items: [
      { name: 'תחנת הפתיחה', settings: { question: 'מה גובה המגדל?' } },
      { name: 'תחנת הפתיחה', settings: { question: 'כמה מדרגות יש?' } },
    ],
  };
  assert.deepEqual([...collectProse(payload)].sort(), ['כמה מדרגות יש?', 'מה גובה המגדל?', 'תחנת הפתיחה'].sort());
});

test('anything without Hebrew is left out', () => {
  assert.deepEqual([...collectProse({ title: 'Welcome aboard', count: 4, on: true })], []);
});

test('technical fields are never translated, Hebrew or not', () => {
  const payload = {
    _id: 'abc',
    type: 'station',
    url: 'https://example.com/תמונה.png',
    backgroundImage: '/images/רקע.png',
    color: '#FF00AA',
    name: 'תחנה ראשונה',
  };
  assert.deepEqual([...collectProse(payload)], ['תחנה ראשונה']);
});

test('a URL sitting in a prose field is still not prose', () => {
  assert.deepEqual([...collectProse({ body: 'https://example.com/עמוד' })], []);
  assert.deepEqual([...collectProse({ body: '/media/קובץ.mp4' })], []);
});

test('applying a translation keeps the shape and leaves the unknown alone', () => {
  const payload = { items: [{ name: 'תחנה', hint: 'רמז' }], meta: { code: 'ABC123' } };
  const out = applyTranslations(payload, new Map([['תחנה', 'Station']]));
  assert.deepEqual(out, { items: [{ name: 'Station', hint: 'רמז' }], meta: { code: 'ABC123' } });
});

test('a recorded answer loses its recording once its words are translated, and only then', () => {
  const recorded = { question: 'יש עדים?', answer: 'הייתה אחת', audioUrl: 'https://cdn/1.mp3' };
  const map = new Map([['יש עדים?', 'Any witnesses?'], ['הייתה אחת', 'There was one']]);
  assert.deepEqual(applyTranslations({ readyAnswers: [recorded] }, map), { readyAnswers: [{ question: 'Any witnesses?', answer: 'There was one' }] });
  assert.deepEqual(applyTranslations(recorded, new Map()), recorded);
});

test('applying does not mutate the payload it was given', () => {
  const payload = { name: 'תחנה' };
  applyTranslations(payload, new Map([['תחנה', 'Station']]));
  assert.equal(payload.name, 'תחנה');
});

test('a translated string in a skipped field stays untouched', () => {
  const out = applyTranslations({ code: 'תחנה', name: 'תחנה' }, new Map([['תחנה', 'Station']]));
  assert.deepEqual(out, { code: 'תחנה', name: 'Station' });
});

test('numbers, booleans and null survive the round trip', () => {
  const payload = { score: 10, done: false, next: null, name: 'תחנה' };
  assert.deepEqual(applyTranslations(payload, new Map()), payload);
});

test('the cache key is per language and per exact wording', () => {
  assert.notEqual(cacheKey('en', 'שלום'), cacheKey('ru', 'שלום'));
  assert.notEqual(cacheKey('en', 'שלום'), cacheKey('en', 'שלום!'));
  assert.equal(cacheKey('en', 'שלום'), cacheKey('en', 'שלום'));
});

test('the default language is handed straight back, untouched', async () => {
  assert.equal(await translateText('שלום', 'he'), 'שלום');
  assert.equal(await translateText('שלום', ''), 'שלום');
});

test('text already in another language is not round-tripped', async () => {
  const english = "Hmm, that's not quite the safest approach.";
  assert.equal(await translateText(english, 'en'), english);
  assert.equal(await translateText('', 'en'), '');
});

test('a batch answered one item short is split in halves instead of dropped', async () => {
  const batch = ['א', 'ב', 'ג', 'ד', 'ה'];
  const asked: number[] = [];
  const ask = async (sources: string[]): Promise<BatchAnswer> => {
    asked.push(sources.length);
    if (sources.length > 2) return 'mismatch';
    return sources.map((source) => `T${source}`);
  };
  assert.deepEqual(await translateInHalves(batch, ask), ['Tא', 'Tב', 'Tג', 'Tד', 'Tה']);
  assert.deepEqual(asked, [5, 3, 2, 2, 1]);
});

test('a single sentence that still comes back wrong is left out, the rest kept', async () => {
  const ask = async (sources: string[]): Promise<BatchAnswer> => (sources.includes('ב') ? 'mismatch' : sources.map((source) => `T${source}`));
  assert.deepEqual(await translateInHalves(['א', 'ב', 'ג'], ask), ['Tא', null, 'Tג']);
});

test('a failed request is not split, so an outage costs one call per batch', async () => {
  let calls = 0;
  const ask = async (): Promise<BatchAnswer> => { calls += 1; return null; };
  assert.deepEqual(await translateInHalves(['א', 'ב', 'ג', 'ד'], ask), [null, null, null, null]);
  assert.equal(calls, 1);
});
