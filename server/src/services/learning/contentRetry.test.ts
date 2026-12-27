import test from 'node:test';
import assert from 'node:assert/strict';

process.env.GEMINI_API_KEY = 'offline-test-key';
process.env.OPENAI_API_KEY = '';

const TOPIC = 'נעילת מכונות';
const SEEN = 'מי רשאי להסיר מנעול אישי?';
const passages = [{ id: 'D1', title: 'נוהל נעילה', text: 'לפני טיפול במכונה עוצרים אותה ונועלים במנעול אישי.' }];
const base = { topics: [TOPIC], passages, language: 'he' as const, meter: { add: () => undefined } };

interface Call {
  model: string;
  prompt: string;
}

function stubGemini(answer: (prompt: string, writes: number) => unknown): Call[] {
  const calls: Call[] = [];
  let writes = 0;
  globalThis.fetch = (async (url: unknown, init?: { body?: unknown }) => {
    const model = /models\/([^:]+):/.exec(String(url))?.[1] ?? '';
    const prompt = String(JSON.parse(String(init?.body)).contents[0].parts[0].text);
    const reader = prompt.startsWith('You are a worker who read only');
    if (!reader) calls.push({ model, prompt });
    if (!reader) writes += 1;
    const text = JSON.stringify(reader ? { answers: [[1], [1], [1]] } : answer(prompt, writes));
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] }), { status: 200 });
  }) as typeof fetch;
  return calls;
}

const question = (text: string) => ({ proof: passages[0].text, text, answers: ['עוצרים ונועלים', 'ממשיכים לעבוד', 'קוראים לחבר', 'מנקים מסביב'], correctIndex: 0, explanation: '', topic: TOPIC, sourceIds: ['D1'] });
const stationWith = (first: string) => ({ title: 'שאלות נעילה', questions: [question(first), question('עובד ניגש למכונה תקועה. מה עליו לעשות?'), question('מה קודם לכל טיפול במכונה?')] });

test('a station that keeps repeating a seen question is told which one, and its last attempt goes to the stronger model', async () => {
  const { writeRetestStation } = await import('./content');
  const { AGENT_MODEL, LEARNING_MODEL } = await import('../aiAgent/gemini');
  const calls = stubGemini((_prompt, writes) => stationWith(writes < 3 ? SEEN : 'מה עושים לפני שפותחים מכונה?'));
  const station = await writeRetestStation({ ...base, kind: 'trivia', count: 3, originalQuestions: [], avoid: [SEEN] });
  assert.equal(station?.kind, 'trivia');
  assert.deepEqual(calls.map((call) => call.model), [LEARNING_MODEL, LEARNING_MODEL, AGENT_MODEL]);
  assert.doesNotMatch(calls[0].prompt, /previous attempt/);
  for (const call of calls.slice(1)) assert.ok(call.prompt.includes(`item 1 repeats an original question word for word: "${SEEN}"`));
});

test('a station that passes at once never reaches the stronger model', async () => {
  const { writeRetestStation } = await import('./content');
  const { LEARNING_MODEL } = await import('../aiAgent/gemini');
  const calls = stubGemini(() => stationWith('מה עושים לפני שפותחים מכונה?'));
  await writeRetestStation({ ...base, kind: 'trivia', count: 3, originalQuestions: [], avoid: [SEEN] });
  assert.deepEqual(calls.map((call) => call.model), [LEARNING_MODEL]);
});

test('a lesson that keeps coming out too short is written by the stronger model in the end', async () => {
  const { writeLesson } = await import('./content');
  const { AGENT_MODEL, LEARNING_MODEL } = await import('../aiAgent/gemini');
  const lesson = (words: number) => ({ title: 'נעילה', text: `${'נועלים '.repeat(words)}במנעול.`, keyPoints: ['עוצרים', 'נועלים'], sourceIds: ['D1'] });
  const calls = stubGemini((_prompt, writes) => lesson(writes < 3 ? 5 : 60));
  const written = await writeLesson({ ...base, maxWords: 150, testName: 'מבחן' });
  assert.equal(written.title, 'נעילה');
  assert.deepEqual(calls.map((call) => call.model), [LEARNING_MODEL, LEARNING_MODEL, AGENT_MODEL]);
});
