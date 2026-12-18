import { test } from 'node:test';
import assert from 'node:assert/strict';
import { costOf, finishOutcome, parseGenerateResponse, parseJson, requestBody, WEB_SEARCH_PRICE_USD } from './gemini';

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
  }, 'gemini-3.8-flash', false);
  assert.equal(result.text, 'שלום');
  assert.deepEqual(result.usage, { inputTokens: 1_000_000, outputTokens: 200_000 });
  assert.equal(result.costUsd, 0.75 + 0.75);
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
  assert.equal(costOf('some-new-model', { inputTokens: 1_000_000, outputTokens: 0 }), 0.75);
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
