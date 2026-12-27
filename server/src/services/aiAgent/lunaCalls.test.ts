import { mock, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.GEMINI_API_KEY = 'offline-google-key';
process.env.OPENAI_API_KEY = 'offline-openai-key';

interface Call {
  model: string;
  thinking?: string;
  key: string | null;
}

type Reply = { text: string } | { status: number };

function stubModels(reply: (call: Call) => Reply): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = (async (url: unknown, init?: { body?: unknown; headers?: Record<string, string> }) => {
    const body = JSON.parse(String(init?.body));
    const openAi = String(url).startsWith('https://api.openai.com/');
    const headers = new Headers(init?.headers);
    const call: Call = openAi
      ? { model: body.model, thinking: body.reasoning?.effort, key: headers.get('authorization') }
      : { model: /models\/([^:]+):/.exec(String(url))?.[1] ?? '', thinking: body.generationConfig.thinkingConfig?.thinkingLevel, key: headers.get('x-goog-api-key') };
    calls.push(call);
    const answer = reply(call);
    if ('status' in answer) return new Response('refused', { status: answer.status });
    return new Response(JSON.stringify(openAi
      ? { status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: answer.text }] }], usage: { input_tokens: 1_000_000, output_tokens: 0 } }
      : { candidates: [{ content: { parts: [{ text: answer.text }] }, finishReason: 'STOP' }] }), { status: 200 });
  }) as typeof fetch;
  return calls;
}

const LUNA = 'gpt-6-luna';
const contents = [{ role: 'user' as const, parts: [{ text: 'x' }] }];

test('with an OpenAI key the chats, lessons, translation and files go to Luna, each with its Google model behind it', async () => {
  const calls = await import('./gemini');
  const luna = { chat: calls.CHAT_CALL, lesson: calls.LESSON_CALL, translation: calls.TRANSLATION_CALL, review: calls.REVIEW_CALL, file: calls.FILE_CALL, part: calls.FILE_PART_CALL, department: calls.DEPARTMENT_CALL };
  for (const [use, call] of Object.entries(luna)) assert.equal(call.model, LUNA, use);
  assert.equal(calls.CHAT_CALL.thinkingLevel, 'low');
  assert.deepEqual(calls.REVIEW_CALL.backup, calls.EDITOR_CALL);
  assert.deepEqual(calls.CHAT_CALL.backup, { model: calls.CHAT_MODEL });
});

test('a call reaches OpenAI with its own key only', async () => {
  const { CHAT_CALL, generate } = await import('./gemini');
  const calls = stubModels(() => ({ text: 'שלום' }));
  const result = await generate({ ...CHAT_CALL, contents });
  assert.equal(result.text, 'שלום');
  assert.equal(result.costUsd, 0.1);
  assert.deepEqual(calls, [{ model: LUNA, thinking: 'low', key: 'Bearer offline-openai-key' }]);
});

test('when OpenAI refuses, the Google model answers with its own settings and not with the thinking of Luna', async () => {
  const warn = mock.method(console, 'warn', () => undefined);
  const { CHAT_CALL, CHAT_MODEL, FILE_CALL, generate, LOW_THINKING } = await import('./gemini');
  const calls = stubModels(({ model }) => (model === LUNA ? { status: 401 } : { text: 'מגוגל' }));
  assert.equal((await generate({ ...CHAT_CALL, contents })).text, 'מגוגל');
  assert.equal((await generate({ ...FILE_CALL, contents })).text, 'מגוגל');
  assert.deepEqual(calls.map(({ model, thinking }) => ({ model, thinking })), [
    { model: LUNA, thinking: 'low' },
    { model: CHAT_MODEL, thinking: undefined },
    { model: LUNA, thinking: 'medium' },
    { model: LOW_THINKING.model, thinking: LOW_THINKING.thinkingLevel },
  ]);
  assert.equal(warn.mock.callCount(), 2);
  warn.mock.restore();
});

test('a call without a backup fails as before', async () => {
  const { AGENT_MODEL, generate } = await import('./gemini');
  const calls = stubModels(() => ({ status: 400 }));
  await assert.rejects(() => generate({ contents }), /Gemini 400/);
  assert.deepEqual(calls.map((call) => call.model), [AGENT_MODEL]);
});

test('the topic of a question and the last try of a lesson stay on Google', async () => {
  const { classifyTopics, writerOf } = await import('../learning/content');
  const { EDITOR_CALL, LEARNING_MODEL, LESSON_CALL } = await import('./gemini');
  const calls = stubModels(() => ({ text: JSON.stringify({ items: [{ key: '1', topic: 'רתמות' }] }) }));
  await classifyTopics([{ key: 'a', text: 'מתי מחליפים רתמה?' }], 'he', [], { add: () => undefined });
  assert.deepEqual(calls.map((call) => call.model), [LEARNING_MODEL]);
  assert.deepEqual([writerOf(1), writerOf(2), writerOf(3)], [LESSON_CALL, LESSON_CALL, EDITOR_CALL]);
});
