import { after, afterEach, before, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import express from 'express';

process.env.GEMINI_API_KEY = 'offline-test-key';
process.env.OPENAI_API_KEY = '';

interface GeminiRequest {
  model: string;
  prompt: string;
}

type Answer = { text: string; finishReason?: string } | { confidence: number } | 'down';

const DECISION = 'decision';
const realFetch = globalThis.fetch;
const STATION_ID = '64b000000000000000000001';
let server: Server;
let baseUrl = '';

function promptOf(body: { input?: string; systemInstruction?: { parts: { text: string }[] }; contents?: { parts: { text: string }[] }[] }): string {
  const system = body.systemInstruction?.parts[0].text ?? '';
  const message = body.contents?.at(-1)?.parts[0].text ?? '';
  return body.input ?? `${system}\n${message}`;
}

function geminiReply(answer: Exclude<Answer, 'down'>): unknown {
  if ('confidence' in answer) return { answers: { decision: { noul: answer.confidence } } };
  return { candidates: [{ content: { parts: [{ text: answer.text }] }, finishReason: answer.finishReason ?? 'STOP' }] };
}

function stubGemini(answer: (request: GeminiRequest) => Answer): GeminiRequest[] {
  const sent: GeminiRequest[] = [];
  globalThis.fetch = (async (url: unknown, init?: { body?: unknown }) => {
    const model = String(url).endsWith('/decisions') ? DECISION : String(url).split('/models/')[1].split(':')[0];
    const request = { model, prompt: promptOf(JSON.parse(String(init?.body))) };
    sent.push(request);
    const reply = answer(request);
    if (reply === 'down') return new Response('overloaded', { status: 503 });
    return new Response(JSON.stringify(geminiReply(reply)), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  return sent;
}

async function post(path: string, body: unknown, lang = 'he'): Promise<{ status: number; json: Record<string, unknown> }> {
  const res = await realFetch(`${baseUrl}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Yooz-Lang': lang },
    body: JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

before(async () => {
  mock.method(console, 'error', () => {});
  const app = express();
  app.use(express.json());
  app.use('/check', (await import('./checkAnswer')).default);
  app.use('/chat', (await import('./avatarChat')).default);
  app.use('/quiz', (await import('./avatarQuiz')).default);
  app.use('/help', (await import('./help')).default);
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(() => {
  globalThis.fetch = realFetch;
});

after(() => {
  server.close();
  server.closeAllConnections();
});

const field = (userAnswer: string, rightAnswer = 'תחבושת') => ({ userAnswer, rightAnswer });

test('a typed answer is right from half confidence up, and an exact match never reaches the model', async () => {
  const sent = stubGemini(({ prompt }) => ({ confidence: prompt.includes('תחבושט') ? 0.5 : 0.49 }));
  const { json } = await post('/check', { fields: [field('תחבושט'), field('סולם'), field(' תחבושת ')] });
  assert.deepEqual(json.results, [true, false, true]);
  assert.deepEqual(sent.map((each) => each.model), [DECISION, DECISION]);
});

test('when the decision call is down the chat model answers with the same rules', async () => {
  const sent = stubGemini(({ model, prompt }) => {
    if (model === DECISION) return 'down';
    return { text: prompt.includes('תחבושט') ? 'Yes.' : 'no' };
  });
  const { json } = await post('/check', { fields: [field('תחבושט'), field('סולם')] });
  assert.deepEqual(json.results, [true, false]);
  assert.match(sent.find((each) => each.model !== DECISION)?.prompt ?? '', /Accept spelling and typing mistakes/);
});

test('a check nobody could make is an error, not a wrong answer', async () => {
  stubGemini(() => 'down');
  assert.equal((await post('/check', { fields: [field('תחבושט')] })).status, 500);
  stubGemini(({ model }) => (model === DECISION ? 'down' : { text: '' }));
  assert.equal((await post('/check', { fields: [field('תחבושט')] })).status, 500);
});

test('one field that could not be checked leaves the other fields as they are', async () => {
  const failFor = (word: string) => ({ prompt }: GeminiRequest): Answer => (prompt.includes(word) ? 'down' : { confidence: 0.1 });
  stubGemini(failFor('תחבושט'));
  assert.equal((await post('/check', { fields: [field('תחבושת'), field('תחבושט')] })).status, 500);
  const { json } = await post('/check', { fields: [field('סולם'), field('תחבושט'), field('תחבושת')] });
  assert.deepEqual(json.results, [false, null, true]);
});

const riddle = { characterName: 'סבתא מזל', detectiveRiddle: 'המפתח מתחת לעציץ', optionalAnswers: ['יעקב תמיד שוכח איפה הוא שם דברים'] };
const LEAK = 'תחפש מתחת לעציץ';
const SAFE = 'אין לי מושג, חמוד';
const FALLBACK = 'אני עוד לא יודע לענות על זה...';
const ask = (settings: unknown = riddle) => post('/chat', { message: 'איפה המפתח?', settings });

test('a reply that gives the solution away is written once more with the reason', async () => {
  const sent = stubGemini(({ model, prompt }) => {
    if (model === DECISION) return { confidence: prompt.includes(LEAK) ? 0.3 : 0.29 };
    return { text: prompt.includes('נפסלה') ? SAFE : LEAK };
  });
  assert.equal((await ask()).json.response, SAFE);
  assert.equal(sent.length, 4);
  assert.ok(sent[2].prompt.includes(LEAK));
});

test('two leaking replies end in the stock line, and a failed leak check lets the first reply through', async () => {
  stubGemini(({ model }) => (model === DECISION ? { confidence: 0.9 } : { text: LEAK }));
  assert.equal((await ask()).json.response, FALLBACK);
  const sent = stubGemini(({ model }) => (model === DECISION ? 'down' : { text: SAFE }));
  assert.equal((await ask()).json.response, SAFE);
  assert.equal(sent.length, 2);
});

test('there is no leak check without a secret, or on a line the author approved word for word', async () => {
  const noSecret = stubGemini(() => ({ text: SAFE }));
  await ask({ characterName: 'סבתא מזל' });
  assert.equal(noSecret.length, 1);
  const approved = stubGemini(() => ({ text: riddle.optionalAnswers[0] }));
  assert.equal((await ask()).json.response, riddle.optionalAnswers[0]);
  assert.equal(approved.length, 1);
});

test('a reply cut in the middle is never shown', async () => {
  stubGemini(() => ({ text: 'ערב טוב, המ', finishReason: 'MAX_TOKENS' }));
  assert.equal((await ask()).json.response, FALLBACK);
  const help = await post('/help', { message: 'נתקעתי', lang: 'he' });
  assert.equal(help.json.source, 'fallback');
  assert.ok(!String(help.json.response).includes('ערב טוב'));
});

async function stubStation(): Promise<void> {
  const { Station } = await import('../models/Station');
  const question = { text: 'מה בודקים ברתמה?', idealAnswer: 'תפרים, ומדווחים למנכ"ל', teachingPoint: 'בודקים לפני כל עלייה.' };
  mock.method(Station, 'findById', (() => ({ lean: async () => ({ type: 'avatarQuiz', settings: { questions: [question] } }) })) as never);
}

test('a graded answer that was cut falls back to the local judge, and acronyms reach the model without a quote that would cut them', async () => {
  await stubStation();
  const sent = stubGemini(() => ({ text: '{"verdict":"correct","score":95,"reaction":"יפה', finishReason: 'MAX_TOKENS' }));
  const { json } = await post('/quiz', { stationId: STATION_ID, questionIndex: 0, answer: 'מדווחים לסמנכ"ל' });
  assert.equal(json.source, 'fallback');
  assert.ok(sent[0].prompt.includes('למנכ״ל') && sent[0].prompt.includes('לסמנכ״ל'));
});

test('a follow-up answers in the language of the player', async () => {
  await stubStation();
  const sent = stubGemini(() => ({ text: 'Before every climb.' }));
  const followUp = { stationId: STATION_ID, questionIndex: 0, mode: 'followup', message: 'How often?' };
  assert.equal((await post('/quiz', followUp, 'en')).json.reply, 'Before every climb.');
  await post('/quiz', followUp, 'he');
  assert.match(sent[0].prompt, /Reply only in English/);
  assert.ok(!sent[0].prompt.includes('ענו בעברית'));
  assert.ok(sent[1].prompt.includes('ענו בעברית'));
});
