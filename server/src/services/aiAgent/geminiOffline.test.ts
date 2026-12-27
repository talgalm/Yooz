import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.GEMINI_API_KEY = 'offline-test-key';
process.env.OPENAI_API_KEY = '';

interface Reply {
  text: string;
  finishReason: string;
}

interface SentBody {
  systemInstruction?: { parts: { text: string }[] };
  contents: { parts: { text?: string }[] }[];
}

function stubGemini(answer: (body: SentBody, call: number) => Reply): SentBody[] {
  const sent: SentBody[] = [];
  globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
    const body = JSON.parse(String(init?.body)) as SentBody;
    sent.push(body);
    const reply = answer(body, sent.length);
    return new Response(JSON.stringify({
      candidates: [{ content: { parts: [{ text: reply.text }] }, finishReason: reply.finishReason }],
      usageMetadata: { promptTokenCount: 1_000_000, candidatesTokenCount: 0 },
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }) as typeof fetch;
  return sent;
}

const promptOf = (body: SentBody) => body.contents[0].parts.map((part) => part.text ?? '').join('');
const topics = (...names: string[]) => JSON.stringify({ topics: names });

test('a glitch is asked again once and billed, a cut answer is an error at once', async () => {
  const { generate, IncompleteAnswer } = await import('./gemini');
  const sent = stubGemini((_body, call) => (call === 1 ? { text: '', finishReason: 'OTHER' } : { text: 'שלום', finishReason: 'STOP' }));
  const result = await generate({ model: 'gemini-2.5-flash-lite', contents: [{ role: 'user', parts: [{ text: 'x' }] }] });
  assert.equal(result.text, 'שלום');
  assert.equal(sent.length, 2);
  assert.equal(result.costUsd, 0.2);
  const cut = stubGemini(() => ({ text: '{"topics": ["ע', finishReason: 'MAX_TOKENS' }));
  await assert.rejects(() => generate({ model: 'gemini-2.5-flash-lite', contents: [{ role: 'user', parts: [{ text: 'x' }] }] }), (err: unknown) => err instanceof IncompleteAnswer && err.finishReason === 'MAX_TOKENS' && err.costUsd === 0.1);
  assert.equal(cut.length, 1);
});

test('a call that limits its attempts stops there when Gemini is down', async () => {
  const { generate } = await import('./gemini');
  let calls = 0;
  globalThis.fetch = (async () => {
    calls += 1;
    return new Response('overloaded', { status: 503 });
  }) as typeof fetch;
  await assert.rejects(() => generate({ contents: [], attempts: 1 }), /Gemini 503/);
  assert.equal(calls, 1);
});

test('topics of a long document come from every part and are merged once, and a blocked answer leaves no topics but a note', async () => {
  const { suggestTopics } = await import('./knowledgeBank');
  const part = (n: number) => `${`פרק ${n}: ${'מילה '.repeat(30)}\n`.repeat(500)}`;
  const text = [1, 2, 3].map(part).join('');
  const sent = stubGemini((body) => {
    const prompt = promptOf(body);
    if (prompt.includes('Topics found in its')) return { text: topics('עבודה בגובה', 'כיבוי אש', 'עזרה ראשונה'), finishReason: 'STOP' };
    const chapter = /פרק (\d)/.exec(prompt)?.[1];
    return { text: topics(`נושא ${chapter}`, 'בטיחות כללית'), finishReason: 'STOP' };
  });
  const result = await suggestTopics('נוהל', text);
  assert.ok(text.length > 160_000);
  const partPrompts = sent.slice(0, -1).map(promptOf);
  assert.ok(partPrompts.length >= 3);
  assert.ok(partPrompts.some((prompt) => prompt.includes('פרק 1')) && partPrompts.some((prompt) => prompt.includes('פרק 3')));
  assert.match(promptOf(sent[sent.length - 1]), /- נושא 1\n[\s\S]*- נושא 3/);
  assert.equal((promptOf(sent[sent.length - 1]).match(/בטיחות כללית/g) ?? []).length, 1);
  assert.deepEqual(result.topics, ['עבודה בגובה', 'כיבוי אש', 'עזרה ראשונה']);
  assert.deepEqual(result.notes, []);

  stubGemini(() => ({ text: '', finishReason: 'SAFETY' }));
  const blocked = await suggestTopics('נוהל', 'טקסט קצר על בטיחות באתר בנייה');
  assert.deepEqual(blocked.topics, []);
  assert.deepEqual(blocked.notes, ['topics_failed:SAFETY']);
});

test('a decision is one question about one text, and an answer without a number is an error', async () => {
  const { decide } = await import('./gemini');
  const sent: { url: string; body: { input: string; questions: Record<string, { type: string; instructions: string }> } }[] = [];
  const reply = (data: unknown) => {
    globalThis.fetch = (async (url: unknown, init?: { body?: unknown }) => {
      sent.push({ url: String(url), body: JSON.parse(String(init?.body)) });
      return new Response(JSON.stringify(data), { status: 200, headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch;
  };
  reply({ answers: { decision: { noul: 0.93 } }, usage: { total_input_tokens: 1_000_000 } });
  assert.deepEqual(await decide('תשובה', 'Is it right?', 1000), { confidence: 0.93, costUsd: 0.1 });
  assert.match(sent[0].url, /\/v1beta\/decisions$/);
  assert.equal(sent[0].body.input, 'תשובה');
  assert.equal(sent[0].body.questions.decision.instructions, 'Is it right?');
  reply({ answers: {} });
  await assert.rejects(decide('תשובה', 'Is it right?', 1000), /no decision/);
});

test('a search question is marked as a query for the embedding model, a stored passage stays as it is', async () => {
  const { embeddingInput } = await import('./gemini');
  assert.equal(embeddingInput('מי בודק את הפיגום?', 'RETRIEVAL_QUERY'), 'task: search result | query: מי בודק את הפיגום?');
  assert.equal(embeddingInput('הפיגום נבדק כל שבוע', 'RETRIEVAL_DOCUMENT'), 'הפיגום נבדק כל שבוע');
});
