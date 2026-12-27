import { test } from 'node:test';
import assert from 'node:assert/strict';

process.env.GEMINI_API_KEY = 'offline-test-key';
process.env.OPENAI_API_KEY = '';

test('a file goes with all its topics to the departments it is written for, and the AI is asked only for those', async () => {
  const { pickTopics } = await import('./topicAssignment');
  const sent: { prompt: string; asked: string[] }[] = [];
  globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
    const body = JSON.parse(String(init?.body));
    sent.push({ prompt: body.contents[0].parts[0].text, asked: Object.keys(body.generationConfig.responseJsonSchema.properties) });
    const text = JSON.stringify({ writtenFor: ['D2: סניף חיפה - קופה'] });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason: 'STOP' }] }), { status: 200 });
  }) as typeof fetch;
  const departments = [{ id: 'deli', name: 'מעדנייה', site: 'סניף חיפה' }, { id: 'till', name: 'קופה', site: 'סניף חיפה' }];
  const picked = await pickTopics('מרכול פלוס', { title: 'נוהל קופה', topics: ['פתיחת קופה', 'סגירת קופה'], text: 'הנוהל חל על הקופאים.' }, departments);
  assert.deepEqual([...picked], [['deli', []], ['till', ['פתיחת קופה', 'סגירת קופה']]]);
  assert.equal(sent.length, 1);
  assert.match(sent[0].prompt, /^Company: מרכול פלוס\nDocument: נוהל קופה\nOpening of the document:\nהנוהל חל על הקופאים\./);
  assert.deepEqual(sent[0].asked, ['writtenFor']);
});
