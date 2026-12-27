import { mock, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.GEMINI_API_KEY = 'offline-test-key';
process.env.OPENAI_API_KEY = '';

interface Call {
  model: string;
  prompt: string;
}

type Candidate = Record<string, unknown>;

const answered = (value: unknown): Candidate => ({ content: { parts: [{ text: typeof value === 'string' ? value : JSON.stringify(value) }] }, finishReason: 'STOP' });

function stubGemini(...replies: (Candidate | number)[]): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = (async (url: unknown, init?: { body?: unknown }) => {
    const reply = replies[Math.min(calls.length, replies.length - 1)];
    calls.push({ model: /models\/([^:]+):/.exec(String(url))?.[1] ?? '', prompt: String(JSON.parse(String(init?.body)).contents[0].parts[0].text) });
    return typeof reply === 'number' ? new Response('refused', { status: reply }) : new Response(JSON.stringify({ candidates: [reply] }), { status: 200 });
  }) as typeof fetch;
  return calls;
}

const meter = { add: () => undefined };
const HARNESS = '6b204b298dd68af0014a4610:0';
const LADDER = '6b204b298dd68af0014a4610:1';
const SCAFFOLD = '6b204b298dd68af0014a4611:0';
const questions = [
  { key: HARNESS, text: 'מתי מחליפים רתמה?' },
  { key: LADDER, text: 'באיזו זווית מציבים סולם?' },
  { key: SCAFFOLD, text: 'מי בודק את הפיגום?' },
];

test('questions go out under short numbers and the answers come back under their own keys, brackets or not', async () => {
  const { classifyTopics } = await import('./content');
  const { LEARNING_MODEL } = await import('../aiAgent/gemini');
  const calls = stubGemini(answered({ items: [{ key: '[1]', topic: 'רתמות' }, { key: '2', topic: 'סולמות' }, { key: ' [3] ', topic: 'פיגומים' }, { key: '4', topic: 'נושא שלא נשאל' }] }));
  const found = await classifyTopics(questions, 'he', [], meter);
  assert.deepEqual([...found], [[HARNESS, 'רתמות'], [LADDER, 'סולמות'], [SCAFFOLD, 'פיגומים']]);
  assert.deepEqual(calls.map((call) => call.model), [LEARNING_MODEL]);
  assert.match(calls[0].prompt, /\[1\] מתי מחליפים רתמה\?\n\[2\] באיזו/);
  assert.ok(!calls[0].prompt.includes(HARNESS));
});

test('a question left without a topic is asked once more, with the names already given', async () => {
  const { classifyTopics } = await import('./content');
  const calls = stubGemini(
    answered({ items: [{ key: '1', topic: 'רתמות' }, { key: '3', topic: 'פיגומים' }] }),
    answered({ items: [{ key: '1', topic: 'סולמות' }] }),
  );
  const found = await classifyTopics(questions, 'he', ['סולמות'], meter);
  assert.equal(found.get(LADDER), 'סולמות');
  assert.equal(found.get(HARNESS), 'רתמות');
  assert.equal(calls.length, 2);
  assert.match(calls[1].prompt, /\[1\] באיזו זווית מציבים סולם\?$/);
  assert.match(calls[1].prompt, /fit: סולמות; רתמות; פיגומים/);
  assert.ok(!calls[1].prompt.includes('מתי מחליפים רתמה?'));
});

test('topics that came back are kept when the second ask gives nothing or fails', async () => {
  const { classifyTopics } = await import('./content');
  const partial = answered({ items: [{ key: '1', topic: 'רתמות' }] });
  const stillMissing = stubGemini(partial, answered({ items: [] }));
  assert.deepEqual([...(await classifyTopics(questions, 'he', [], meter))], [[HARNESS, 'רתמות']]);
  assert.equal(stillMissing.length, 2);
  mock.method(console, 'error', () => undefined);
  stubGemini(partial, 400);
  assert.deepEqual([...(await classifyTopics(questions, 'he', [], meter))], [[HARNESS, 'רתמות']]);
  stubGemini(answered({ items: [] }), 400);
  await assert.rejects(classifyTopics(questions, 'he', [], meter), /Gemini 400/);
  mock.restoreAll();
});

test('a web answer without sources is asked for once more and dropped when the second has none either', async () => {
  const { gatherMaterial } = await import('./content');
  const { SEARCH_MODEL } = await import('../aiAgent/gemini');
  const { KnowledgeDocument } = await import('../../models');
  mock.method(KnowledgeDocument, 'find', () => ({ lean: async () => [] }));
  const fromMemory = answered('עבודה בגובה היא מעל שני מטרים.');
  const fromTheWeb = { ...answered('מעל שני מטרים, לפי התקנות.'), groundingMetadata: { groundingChunks: [{ web: { uri: 'https://example.org/heights', title: 'example.org' } }] } };
  const input = { bankKey: 'bank', documentIds: [], topics: ['עבודה בגובה'], originalQuestions: [{ text: 'מאיזה גובה נדרשת הדרכה?', correctAnswer: 'שני מטרים' }], testName: 'בטיחות', webSearch: true, language: 'he' as const, meter };
  const retried = stubGemini(fromMemory, fromTheWeb);
  const passages = await gatherMaterial(input);
  assert.deepEqual(passages.map(({ title, text }) => [title, text]), [['example.org', 'מעל שני מטרים, לפי התקנות.'], ['בטיחות', 'מאיזה גובה נדרשת הדרכה? - שני מטרים']]);
  assert.deepEqual(retried.map((call) => call.model), [SEARCH_MODEL, SEARCH_MODEL]);
  const neverSearched = stubGemini(fromMemory);
  assert.deepEqual((await gatherMaterial(input)).map((passage) => passage.id), ['T1']);
  assert.equal(neverSearched.length, 2);
  mock.restoreAll();
});
