import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.GEMINI_API_KEY = 'offline-test-key';
process.env.OPENAI_API_KEY = '';

interface Call {
  model: string;
  thinkingLevel?: string;
  prompt: string;
}

function stubGemini(topicsFor: (prompt: string) => string[]): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = (async (url: unknown, init?: { body?: unknown }) => {
    const body = JSON.parse(String(init?.body));
    const prompt = String(body.contents[0].parts[0].text);
    calls.push({ model: /models\/([^:]+):/.exec(String(url))?.[1] ?? '', thinkingLevel: body.generationConfig.thinkingConfig?.thinkingLevel, prompt });
    const text = JSON.stringify({ topics: topicsFor(prompt) });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] }), { status: 200 });
  }) as typeof fetch;
  return calls;
}

const isMerge = (call: Call) => call.prompt.includes('Topics found in its');

test('a file read in one piece goes once to the strong model on low thinking', async () => {
  const { suggestTopics } = await import('./knowledgeBank');
  const { LOW_THINKING } = await import('./gemini');
  const calls = stubGemini(() => ['עבודה בגובה']);
  assert.deepEqual((await suggestTopics('נוהל', 'טקסט קצר על עבודה בגובה')).topics, ['עבודה בגובה']);
  assert.deepEqual(calls.map(({ model, thinkingLevel }) => ({ model, thinkingLevel })), [LOW_THINKING]);
});

test('the parts of a long file go to the light model, and only the short lists reach the strong one', async () => {
  const { suggestTopics } = await import('./knowledgeBank');
  const { LOW_THINKING, RESEARCH_MODEL } = await import('./gemini');
  const calls = stubGemini((prompt) => (prompt.includes('Topics found in its') ? ['כל הנושאים'] : [`נושא ${/part (\d) of/.exec(prompt)?.[1]}`]));
  const result = await suggestTopics('ספר נהלים', 'שורה בנוהל ארוך.\n'.repeat(12_000));
  const parts = calls.filter((call) => !isMerge(call));
  const merges = calls.filter(isMerge);
  assert.equal(parts.length, 3);
  assert.ok(parts.every((call) => call.model === RESEARCH_MODEL && call.thinkingLevel === undefined));
  assert.deepEqual(merges.map(({ model, thinkingLevel }) => ({ model, thinkingLevel })), [LOW_THINKING]);
  assert.match(merges[0].prompt, /- נושא 1\n- נושא 2\n- נושא 3/);
  assert.ok(merges[0].prompt.length < 500);
  assert.deepEqual(result.topics, ['כל הנושאים']);
});
