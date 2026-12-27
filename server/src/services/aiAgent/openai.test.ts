import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isOpenAiModel, openAiRequest, parseOpenAiResponse, strictSchema, withoutNulls } from './openai';

const message = (text: string) => ({ type: 'message', content: [{ type: 'output_text', text }] });

test('a strict schema closes every object and lets an optional field be null', () => {
  const strict = strictSchema({
    type: 'object',
    properties: { title: { type: 'string' }, note: { type: 'string' }, items: { type: 'array', minItems: 2, items: { type: 'object', properties: { key: { type: 'string' } }, required: ['key'] } } },
    required: ['title', 'items'],
  });
  assert.deepEqual(strict, {
    type: 'object',
    properties: {
      title: { type: 'string' },
      note: { anyOf: [{ type: 'string' }, { type: 'null' }] },
      items: { type: 'array', minItems: 2, items: { type: 'object', properties: { key: { type: 'string' } }, required: ['key'], additionalProperties: false } },
    },
    required: ['title', 'note', 'items'],
    additionalProperties: false,
  });
});

test('a list of texts loses its length limits, since the model fills them with junk', () => {
  assert.deepEqual(strictSchema({ type: 'array', items: { type: 'string' }, minItems: 3, maxItems: 5 }), { type: 'array', items: { type: 'string' } });
});

test('building a strict schema leaves the original schema as it was', () => {
  const schema = { type: 'object', properties: { list: { type: 'array', items: { type: 'string' }, minItems: 1 } }, required: [] };
  const before = JSON.stringify(schema);
  strictSchema(schema);
  assert.equal(JSON.stringify(schema), before);
});

test('fields that came back null are dropped at every depth, false and zero stay', () => {
  assert.deepEqual(withoutNulls({ a: null, b: false, c: 0, d: [{ e: null, f: 'x' }] }), { b: false, c: 0, d: [{ f: 'x' }] });
});

test('a request keeps the turns, sends the system text apart and asks not to be stored', () => {
  const request = openAiRequest('gpt-6-luna', {
    system: 'כללים',
    thinkingLevel: 'low',
    maxOutputTokens: 200,
    contents: [{ role: 'user', parts: [{ text: 'שלום' }] }, { role: 'model', parts: [{ text: 'היי' }] }, { role: 'user', parts: [{ text: 'מה' }, { text: 'נשמע' }] }],
  });
  assert.equal(request.store, false);
  assert.equal(request.instructions, 'כללים');
  assert.deepEqual(request.reasoning, { effort: 'low' });
  assert.deepEqual(request.input, [{ role: 'user', content: 'שלום' }, { role: 'assistant', content: 'היי' }, { role: 'user', content: 'מה\nנשמע' }]);
  assert.ok(Number(request.max_output_tokens) > 10_000);
  assert.equal('text' in request, false);
});

test('an answer is read past the reasoning, and cached text costs a tenth', () => {
  const result = parseOpenAiResponse({
    status: 'completed',
    output: [{ type: 'reasoning' }, message('{"a":1,"b":null}')],
    usage: { input_tokens: 2_000_000, input_tokens_details: { cached_tokens: 1_000_000 }, output_tokens: 1_000_000 },
  }, { json: true });
  assert.equal(result.text, '{"a":1}');
  assert.equal(result.finishReason, 'STOP');
  assert.equal(result.costUsd, 0.1 + 0.01 + 0.5);
});

test('a cut, blocked, refused or failed answer is never taken as complete', () => {
  const finish = (data: Parameters<typeof parseOpenAiResponse>[0]) => parseOpenAiResponse(data, { json: false }).finishReason;
  assert.equal(finish({ status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [message('חצי')] }), 'MAX_TOKENS');
  assert.equal(finish({ status: 'incomplete', incomplete_details: { reason: 'content_filter' } }), 'SAFETY');
  assert.equal(finish({ status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal' }] }] }), 'SAFETY');
  assert.equal(finish({ status: 'failed' }), 'OTHER');
});

test('only the GPT models go to OpenAI', () => {
  assert.equal(isOpenAiModel('gpt-6-luna'), true);
  assert.equal(isOpenAiModel('gemini-3.8-flash'), false);
});
