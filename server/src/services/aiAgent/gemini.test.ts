import { test } from 'node:test';
import assert from 'node:assert/strict';
import { costOf, EDITOR_CALL, finishOutcome, parseGenerateResponse, parseJson, priceFor, requestBody, WEB_SEARCH_PRICE_USD } from './gemini';

test('only a natural stop is a complete answer, a cut or blocked one is an error and a glitch is tried again', () => {
  assert.equal(finishOutcome('STOP'), 'complete');
  for (const reason of ['MAX_TOKENS', 'SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'LANGUAGE']) assert.equal(finishOutcome(reason), 'fail', reason);
  for (const reason of ['OTHER', 'MALFORMED_FUNCTION_CALL', 'RECITATION', 'UNKNOWN']) assert.equal(finishOutcome(reason), 'retry', reason);
});

test('a prompt blocked before any candidate reports why', () => {
  const blocked = parseGenerateResponse({ promptFeedback: { blockReason: 'SAFETY' } }, 'gemini-3.8-flash', false);
  assert.equal(blocked.finishReason, 'SAFETY');
  assert.equal(blocked.text, '');
  const cut = parseGenerateResponse({ candidates: [{ content: { parts: [{ text: '{"topics": ["a' }] }, finishReason: 'MAX_TOKENS' }] }, 'gemini-3.8-flash', false);
  assert.equal(finishOutcome(cut.finishReason), 'fail');
});

test('a reply with thinking keeps the thought out of the text but bills its tokens', () => {
  const result = parseGenerateResponse({
    candidates: [{
      content: { role: 'model', parts: [{ text: 'planning...', thought: true }, { text: 'שלום' }] },
      finishReason: 'STOP',
    }],
    usageMetadata: { promptTokenCount: 1_000_000, candidatesTokenCount: 100_000, thoughtsTokenCount: 100_000 },
  }, 'gemini-3.1-flash-lite', false);
  assert.equal(result.text, 'שלום');
  assert.deepEqual(result.usage, { inputTokens: 1_000_000, outputTokens: 200_000 });
  assert.equal(result.costUsd, 0.25 + 0.3);
});

test('function calls and their signatures stay in the model turn for the next request', () => {
  const result = parseGenerateResponse({
    candidates: [{ content: { parts: [{ functionCall: { name: 'search_bank', args: { query: 'גובה' } }, thoughtSignature: 'sig' }] } }],
  }, 'gemini-3.8-flash', false);
  assert.deepEqual(result.functionCalls, [{ name: 'search_bank', args: { query: 'גובה' } }]);
  assert.equal(result.content.parts[0].thoughtSignature, 'sig');
  assert.equal(result.content.role, 'model');
});

test('a grounded search returns each web source once and adds the search price', () => {
  const result = parseGenerateResponse({
    candidates: [{
      content: { parts: [{ text: 'x' }] },
      groundingMetadata: { groundingChunks: [{ web: { uri: 'https://a', title: 'a.gov.il' } }, { web: { uri: 'https://a', title: 'a.gov.il' } }, { web: { uri: 'https://b' } }] },
    }],
  }, 'gemini-3.8-flash', true);
  assert.deepEqual(result.sources, [{ title: 'a.gov.il', url: 'https://a' }, { title: 'https://b', url: 'https://b' }]);
  assert.equal(result.costUsd, WEB_SEARCH_PRICE_USD);
});

test('an unknown model is priced like the agent model, never as free', () => {
  const usage = { inputTokens: 1_000_000, outputTokens: 1_000_000 };
  for (const day of ['2026-12-26', '2027-01-02']) assert.equal(costOf('some-new-model', usage, new Date(day)), costOf('gemini-3.8-flash', usage, new Date(day)));
  assert.ok(costOf('some-new-model', usage) > 0);
});

test('3.8 Flash costs double from the first of January 2027, the other models keep their price', () => {
  assert.deepEqual(priceFor('gemini-3.8-flash', new Date('2026-12-31T23:59:59Z')), { inputPerMillion: 0.75, outputPerMillion: 3.75 });
  assert.deepEqual(priceFor('gemini-3.8-flash', new Date('2027-01-01T00:00:00Z')), { inputPerMillion: 1.5, outputPerMillion: 7.5 });
  assert.deepEqual(priceFor('gemini-3.1-flash-lite', new Date('2027-06-01')), priceFor('gemini-3.1-flash-lite', new Date('2026-12-26')));
});

test('embeddings cost 0.20 dollars per million tokens and 1,000 web searches cost 14 dollars', () => {
  assert.equal(costOf('gemini-embedding-2', { inputTokens: 1_000_000, outputTokens: 0 }), 0.2);
  assert.equal(Math.round(WEB_SEARCH_PRICE_USD * 1000), 14);
});

test('JSON is read even when the model wraps it in a code fence', () => {
  assert.deepEqual(parseJson('```json\n{"a":1}\n```'), { a: 1 });
  assert.equal(parseJson('not json'), null);
});

test('a required function makes the model call it instead of answering in text', () => {
  const body = requestBody({ contents: [], tools: [{ name: 'finish_research', description: '', parameters: { type: 'object' } }], requiredFunction: 'finish_research' });
  assert.deepEqual(body.toolConfig, { functionCallingConfig: { mode: 'ANY', allowedFunctionNames: ['finish_research'] } });
  assert.equal(requestBody({ contents: [] }).toolConfig, undefined);
});

test('a call can ask the model to think less, and a call that does not ask sends no thinking level', () => {
  const config = (options: Parameters<typeof requestBody>[0]) => requestBody(options).generationConfig as Record<string, unknown>;
  assert.deepEqual(config({ ...EDITOR_CALL, contents: [] }).thinkingConfig, { thinkingLevel: 'low' });
  assert.equal('thinkingConfig' in config({ contents: [] }), false);
});
