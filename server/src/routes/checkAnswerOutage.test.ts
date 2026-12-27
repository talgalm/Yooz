import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import express from 'express';

process.env.GEMINI_API_KEY = 'offline-google-key';
process.env.OPENAI_API_KEY = 'offline-openai-key';

test('typed answers are still checked when every Google model is out of credit', async () => {
  mock.method(console, 'error', () => undefined);
  const realFetch = globalThis.fetch;
  const app = express();
  app.use(express.json());
  app.use('/check', (await import('./checkAnswer')).default);
  const server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
  globalThis.fetch = (async (url: unknown, init?: { body?: unknown }) => {
    if (!String(url).startsWith('https://api.openai.com/')) return new Response('Your prepayment credits are depleted', { status: 402 });
    const text = String(init?.body).includes('תחבושט') ? 'yes' : 'no';
    return new Response(JSON.stringify({ status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text }] }] }), { status: 200 });
  }) as typeof fetch;
  try {
    const res = await realFetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/check`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fields: [{ userAnswer: 'תחבושט', rightAnswer: 'תחבושת' }, { userAnswer: 'סולם', rightAnswer: 'תחבושת' }] }),
    });
    assert.deepEqual(await res.json(), { results: [true, false] });
  } finally {
    globalThis.fetch = realFetch;
    server.close();
    server.closeAllConnections();
  }
});
