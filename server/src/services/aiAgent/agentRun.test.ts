import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import { RUNNING_STATUSES, type DraftStation, type GenerationPlan, type StationKind } from './types';

process.env.GEMINI_API_KEY = 'offline-test-key';
process.env.OPENAI_API_KEY = '';

const DOCUMENT_ID = new Types.ObjectId();
const TOPICS = ['נעילה', 'ניתוק'];
const CALL_USD_TOKENS = 1000;

type Step = 'analyze' | 'research' | 'plan' | 'write' | 'check';

interface Call {
  step: Step;
  model: string;
  thinkingLevel?: string;
  prompt: string;
}

type Answer = { json: unknown } | { call: Record<string, unknown> } | { text: string; finishReason?: string } | { status: number };

function stepOf(prompt: string, body: string): Step {
  if (prompt.startsWith('You are the senior editor')) return 'check';
  if (body.includes('finish_research')) return 'research';
  if (body.includes('A short attractive activity title')) return 'analyze';
  return body.includes('A welcome message of 1-3 sentences') ? 'plan' : 'write';
}

const statement = (text: string, isTrue: boolean) => ({ text, isTrue, sourceIds: ['P1'] });
const written = (name: string) => ({ stationTitle: name, stationDescription: 'תיאור', statements: [1, 2, 3, 4].map((n) => statement(`${name}: עובד מספר ${n} נעל את המכונה.`, n < 4)) });
const found = { topics: TOPICS.map((topic) => ({ topic, evidenceIds: ['P1'] })) };
const nothing = { topics: TOPICS.map((topic) => ({ topic, evidenceIds: [] })) };
const clean = { offTopic: [], activity: { changed: false, problem: '', title: '', intro: '', outro: '' }, fixes: [] };

function planOf(activities: number, kind: StationKind = 'trueFalse'): GenerationPlan {
  const stations = (a: number) => [1, 2].map((n) => ({ kind, title: `תחנה ${a}${n}`, teaches: `נעילה ${a}${n}`, topic: TOPICS[0], evidenceIds: ['P1'] }));
  return { activities: Array.from({ length: activities }, (_, a) => ({ title: `פעילות ${a + 1}`, intro: 'פתיחה', outro: 'סיום', stations: stations(a + 1) })), notes: '' };
}

function stubGemini(answers: Partial<Record<Step, (call: Call, turn: number) => Answer>>, activities: number): Call[] {
  const calls: Call[] = [];
  const usual: Record<Step, (call: Call) => Answer> = {
    analyze: () => ({ json: { title: 'נעילה', topics: TOPICS, audience: 'עובדים', learnerLevel: 'מתחילים' } }),
    research: () => ({ call: found }),
    plan: () => ({ json: planOf(activities) }),
    write: ({ prompt }) => ({ json: written(/Title idea: ([^.]+)\./.exec(prompt)?.[1] ?? '') }),
    check: () => ({ json: clean }),
  };
  globalThis.fetch = (async (url: unknown, init?: { body?: unknown }) => {
    const body = String(init?.body);
    if (String(url).includes('batchEmbedContents')) return new Response(JSON.stringify({ embeddings: [{ values: [1, 0] }] }), { status: 200 });
    const sent = JSON.parse(body);
    const prompt = String(sent.contents[0].parts[0].text);
    const call: Call = { step: stepOf(prompt, body), model: /models\/([^:]+):/.exec(String(url))?.[1] ?? '', thinkingLevel: sent.generationConfig.thinkingConfig?.thinkingLevel, prompt };
    calls.push(call);
    const answer = (answers[call.step] ?? usual[call.step])(call, calls.filter((each) => each.step === call.step).length);
    if ('status' in answer) return new Response('no', { status: answer.status });
    const part = 'call' in answer ? { functionCall: { name: 'finish_research', args: answer.call } } : { text: 'json' in answer ? JSON.stringify(answer.json) : answer.text };
    const finishReason = ('finishReason' in answer && answer.finishReason) || 'STOP';
    return new Response(JSON.stringify({ candidates: [{ content: { role: 'model', parts: [part] }, finishReason }], usageMetadata: { promptTokenCount: CALL_USD_TOKENS } }), { status: 200 });
  }) as typeof fetch;
  return calls;
}

async function run(answers: Parameters<typeof stubGemini>[0], options: { activities?: number; approvePlan?: boolean; actions?: number } = {}) {
  mock.restoreAll();
  const { GenerationRequest, KnowledgeChunk, KnowledgeDocument } = await import('../../models');
  const { continueAfterPlan, runRequest } = await import('./agentRunner');
  const activities = options.activities ?? 1;
  const req = new GenerationRequest({
    requestedByEmail: 'a@b.c',
    bankKey: 'bank',
    mode: 'topic',
    prompt: 'פעילות על נעילת מכונות',
    actions: options.actions ?? 0,
    settings: { stationCount: 2, activityCount: activities, language: 'he', documentIds: [], webSearch: 'off', approvePlan: options.approvePlan ?? false, manualKinds: [] },
  });
  const chunk = { _id: new Types.ObjectId(), documentId: DOCUMENT_ID, index: 0, text: 'עוצרים, מנתקים ונועלים במנעול אישי.', page: 1, heading: 'נעילה', embedding: [1, 0] };
  mock.method(req, 'save', async () => req);
  mock.method(GenerationRequest, 'findOneAndUpdate', async () => req);
  mock.method(GenerationRequest, 'updateOne', async () => ({ modifiedCount: 1 }));
  mock.method(KnowledgeDocument, 'find', () => ({ lean: async () => [{ _id: DOCUMENT_ID, title: 'נוהל נעילה', wordCount: 10 }] }));
  mock.method(KnowledgeChunk, 'createCollection', async () => undefined);
  mock.method(KnowledgeChunk.collection, 'listSearchIndexes', () => { throw new Error('offline'); });
  mock.method(KnowledgeChunk, 'find', () => ({ sort: () => ({ lean: async () => [chunk] }), lean: () => ({ cursor: async function* rows() { yield chunk; } }) }));
  for (const method of ['warn', 'error'] as const) mock.method(console, method, () => undefined);
  const calls = stubGemini(answers, activities);
  await runRequest(String(req._id));
  if (options.approvePlan) {
    assert.equal(req.status, 'awaiting_plan');
    req.status = 'writing';
    continueAfterPlan(String(req._id));
    while (RUNNING_STATUSES.includes(req.status)) await new Promise((resolve) => setTimeout(resolve, 5));
  }
  return { req, calls, of: (step: Step) => calls.filter((call) => call.step === step), logged: (step: string) => req.log.filter((entry) => entry.step === step) };
}

const textsOf = (station: DraftStation) => (station.content.statements as { text: string }[]).map((s) => s.text);

test('research runs on the light model and every other step on the strong one with little thinking', async () => {
  const { AGENT_MODEL, RESEARCH_MODEL } = await import('./gemini');
  const { req, calls } = await run({});
  assert.equal(req.status, 'ready');
  assert.deepEqual(calls.map((call) => call.step), ['analyze', 'research', 'plan', 'write', 'write', 'check']);
  for (const call of calls) assert.deepEqual([call.model, call.thinkingLevel], call.step === 'research' ? [RESEARCH_MODEL, undefined] : [AGENT_MODEL, 'low'], call.step);
});

test('research that finds nothing runs once more on the strong model, and the build goes on', async () => {
  const { AGENT_MODEL, RESEARCH_MODEL } = await import('./gemini');
  const { req, of, logged } = await run({ research: (_call, turn) => ({ call: turn === 1 ? nothing : found }) });
  assert.equal(req.status, 'ready');
  assert.deepEqual(of('research').map((call) => [call.model, call.thinkingLevel]), [[RESEARCH_MODEL, undefined], [AGENT_MODEL, 'low']]);
  assert.deepEqual(req.coverage.map((c) => c.status), ['covered', 'covered']);
  assert.equal(logged('research_again').length, 1);
  assert.equal(req.drafts[0].stations.length, 2);
});

test('research is repeated once at most, not when one topic was found, and not when only the actions for writing are left', async () => {
  const always = await run({ research: () => ({ call: nothing }), plan: () => ({ json: { activities: [], notes: '' } }) });
  assert.equal(always.of('research').length, 2);
  assert.deepEqual([always.req.status, always.req.error], ['failed', 'no_material']);
  const partly = await run({ research: () => ({ call: { topics: [{ topic: TOPICS[0], evidenceIds: ['P1'] }, { topic: TOPICS[1], evidenceIds: [] }] } }) });
  assert.equal(partly.of('research').length, 1);
  const { limitsFor, writingReserve } = await import('./agentRunner');
  const used = limitsFor(2).maxActions - writingReserve(2) - 3;
  const tired = await run({ research: () => ({ call: nothing }), plan: () => ({ json: { activities: [], notes: '' } }) }, { actions: used });
  assert.equal(tired.of('research').length, 1);
  assert.equal(tired.logged('research_again').length, 0);
});

const fixAndRewrite = {
  check: (_call: Call, turn: number): Answer => ({
    json: turn === 1
      ? { ...clean, offTopic: [{ station: 2, reason: 'תחזוקה', instruction: 'Test the personal lock.' }], fixes: [{ station: 1, item: 2, problem: 'טעות', text: 'עובד נעל במנעול אישי.' }] }
      : { ...clean, fixes: [{ station: 1, item: 1, problem: 'לא שלו', text: 'תחנה שכבר נבדקה.' }, { station: 2, item: 3, problem: 'כתיב', text: 'עובד תלה תגית על המנעול.' }] },
  }),
  write: ({ prompt }: Call): Answer => ({ json: written(prompt.includes('Test the personal lock') ? 'נכתבה מחדש' : (/Title idea: ([^.]+)\./.exec(prompt)?.[1] ?? '')) }),
};

test('the check fixes items, has an off topic station written again and checks it once more', async () => {
  const { req, of } = await run(fixAndRewrite);
  assert.equal(req.status, 'ready');
  const [first, second] = req.drafts[0].stations;
  assert.deepEqual([textsOf(first)[0], textsOf(first)[1]], ['תחנה 11: עובד מספר 1 נעל את המכונה.', 'עובד נעל במנעול אישי.']);
  assert.equal(second.title, 'נכתבה מחדש');
  assert.equal(textsOf(second)[2], 'עובד תלה תגית על המנעול.');
  assert.equal(of('write').length, 3);
  assert.match(of('write')[2].prompt, /Title idea: \. It teaches: Test the personal lock\./);
  assert.doesNotMatch(of('write')[2].prompt, /נעילה 12/);
  assert.match(of('write')[2].prompt, /Write this station about the requested topic of the activity\. Test the personal lock\./);
  const checks = of('check').map((call) => call.prompt);
  assert.equal(checks.length, 2);
  assert.match(checks[1], /STATION 2/);
  assert.doesNotMatch(checks[1], /STATION 1|offTopic/);
});

test('an ordering station without a real order becomes questions, or stays marked when its rewrite fails', async () => {
  const cards = ['לא משאילים מפתח', 'לא עוקפים מנעול', 'לא נועלים בשביל אחר'];
  const order = { stationTitle: 'סדר', stationDescription: 'תיאור', rounds: [{ title: 'סדרו את הכללים', cards: cards.map((card, i) => `${i + 1}. ${card}`), sourceIds: ['P1'] }] };
  const question = (n: number) => ({ text: `מה אסור לעשות עם מפתח מספר ${n}?`, answers: [`להשאיל ${n}`, `לשמור ${n}`, `לסמן ${n}`, `לרשום ${n}`], correctIndex: 0, explanation: 'לא משאילים מפתח.', sourceIds: ['P1'] });
  const questions = { stationTitle: 'כללי המפתח', stationDescription: 'תיאור', questions: [1, 2, 3].map(question) };
  const rewritesTo = (rewrite: Answer) => run({
    plan: () => ({ json: planOf(1, 'order') }),
    write: ({ prompt }) => (prompt.includes('which have no fixed order') ? rewrite : { json: { ...order, stationTitle: /Title idea: ([^.]+)\./.exec(prompt)?.[1] ?? '' } }),
    check: (_call, turn) => ({ json: turn === 1 ? { ...clean, noOrder: [{ station: 2, item: 1 }] } : clean }),
  });

  const replaced = await rewritesTo({ json: questions });
  assert.deepEqual(replaced.req.drafts[0].stations.map((station) => station.kind), ['order', 'trivia']);
  assert.deepEqual((replaced.req.drafts[0].stations[0].content.rounds as { cards: string[] }[])[0].cards, cards);
  assert.ok(replaced.of('write').some(({ prompt }) => prompt.includes(`no fixed order: ${cards.join('; ')}`)));
  assert.equal(replaced.of('check').length, 2);

  const failed = await rewritesTo({ status: 400 });
  assert.equal(failed.req.status, 'ready');
  assert.deepEqual(failed.req.drafts[0].stations.map((station) => station.kind), ['order', 'order']);
  assert.ok(failed.req.drafts[0].stations[1].problems.some((problem) => problem.includes('no real order')));
});

test('after a person approved the plan the check fixes items, but never replaces a station', async () => {
  const { req, of } = await run(fixAndRewrite, { approvePlan: true });
  assert.equal(req.status, 'ready');
  const [first, second] = req.drafts[0].stations;
  assert.equal(textsOf(first)[1], 'עובד נעל במנעול אישי.');
  assert.equal(second.title, 'תחנה 12');
  assert.equal(of('write').length, 2);
  assert.equal(of('check').length, 1);
  assert.doesNotMatch(of('check')[0].prompt, /offTopic/);
});

test('an off topic station whose rewrite cannot be used stays as it was written', async () => {
  for (const broken of [{ status: 400 }, { json: { ...written('שבורה'), statements: [] } }] as Answer[]) {
    const { req, of } = await run({ ...fixAndRewrite, write: (call) => (call.prompt.includes('Test the personal lock') ? broken : fixAndRewrite.write(call)) });
    assert.equal(req.status, 'ready');
    assert.equal(req.drafts[0].stations[1].title, 'תחנה 12');
    assert.equal(of('check').length, 1);
  }
});

test('a check that fails, is cut or cannot be read leaves the activity as written, and its cost is still counted', async () => {
  const plain = await run({});
  const perCheck = plain.logged('check')[0].costUsd;
  assert.ok(perCheck > 0);
  const failures: [Answer, number][] = [[{ status: 400 }, 0], [{ text: '{"fixes": [', finishReason: 'MAX_TOKENS' }, perCheck], [{ text: 'not json' }, perCheck], [{ json: { fixes: 'none' } }, perCheck]];
  for (const [answer, costUsd] of failures) {
    const { req, logged } = await run({ check: () => answer });
    assert.equal(req.status, 'ready');
    assert.deepEqual(req.drafts, plain.req.drafts);
    assert.equal(logged('check').length, 0);
    assert.deepEqual(logged('check_failed').map((entry) => entry.costUsd), [costUsd]);
    assert.match(logged('check_failed')[0].message, /לא הושלמה/);
    assert.ok(Math.abs(req.costUsd - req.log.reduce((sum, entry) => sum + entry.costUsd, 0)) < 1e-9);
  }
});

test('every activity of a series gets its own check, and a fix lands in the right one', async () => {
  const { req, of } = await run({
    check: ({ prompt }) => ({ json: prompt.includes('ACTIVITY TITLE: פעילות 2') ? { ...clean, fixes: [{ station: 1, item: 1, problem: 'טעות', text: 'עובד עצר לפני הטיפול.' }] } : clean }),
  }, { activities: 3 });
  assert.equal(of('check').length, 3);
  assert.deepEqual(req.drafts.map((draft) => textsOf(draft.stations[0])[0] === 'עובד עצר לפני הטיפול.'), [false, true, false]);
  assert.ok(of('check').every((call) => (call.prompt.match(/ACTIVITY TITLE/g) ?? []).length === 1));
});
