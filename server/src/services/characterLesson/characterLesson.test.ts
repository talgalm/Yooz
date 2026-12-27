import { afterEach, mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { Types } from 'mongoose';
import type { DraftActivity, Evidence } from '../aiAgent/types';
import type { LessonInput } from './prompts';
import type { WrittenLesson } from './types';

process.env.GEMINI_API_KEY = 'offline-test-key';

afterEach(() => mock.restoreAll());

const PASSAGE = 'לפני עלייה לפיגום יש לוודא שקיים תג ירוק חתום על ידי בונה מוסמך. אם חסר חלק במעקה, אין לעלות על הפיגום, ויש לדווח מיד למנהל העבודה. ההדרכה בתוקף 24 חודשים.';
const TEST_QUESTION = 'מה עושים כאשר מגלים שחסר חלק במעקה הפיגום?';
const TEST_ANSWER = 'לא עולים על הפיגום ומדווחים מיד למנהל העבודה';

const evidence: Evidence[] = [
  { id: 'B1', kind: 'bank', documentTitle: 'נוהל פיגומים', page: 2, text: PASSAGE },
  { id: 'B2', kind: 'bank', documentTitle: 'נוהל חנייה', page: 1, text: 'חונים רק במקומות המסומנים.' },
];

const draft = (kind: DraftActivity['stations'][number]['kind'], content: Record<string, unknown>, evidenceIds = ['B1']) => ({ kind, title: 'תחנה', description: '', content, evidenceIds, problems: [], attempts: 1 });

const drafts: DraftActivity[] = [{
  title: 'פיגומים בטוחים',
  intro: '',
  outro: '',
  stations: [draft('trivia', { questions: [{ text: TEST_QUESTION, answers: ['קושרים חבל', TEST_ANSWER], correctIndex: 1 }] })],
}];

const input: LessonInput = {
  activityTitle: 'פיגומים בטוחים',
  topics: ['פיגומים'],
  language: 'he',
  passages: [evidence[0]],
  test: [{ text: TEST_QUESTION, answer: TEST_ANSWER }],
  person: 'A woman of about 40',
};

const answer = {
  character: { name: 'רונית', role: 'מדריכת בטיחות', look: 'A woman of about 40 with a white helmet and an orange vest' },
  title: 'עלייה לפיגום',
  intro: 'שלום, אני רונית, ונראה מה בודקים לפני שעולים לפיגום.',
  points: [
    { proof: 'לפני עלייה לפיגום יש לוודא שקיים תג ירוק חתום על ידי בונה מוסמך', title: 'התג הירוק', text: 'מתחילים בתג. יש תג ירוק וחתום? אפשר לעלות. אין תג? נשארים למטה.' },
    { proof: 'אם חסר חלק במעקה, אין לעלות על הפיגום, ויש לדווח מיד למנהל העבודה', title: 'מעקה שלם', text: 'עוברים בעיניים על כל צד פתוח. משהו חסר? נשארים למטה ומעדכנים.' },
    { proof: 'ההדרכה בתוקף 24 חודשים', title: 'הדרכה בתוקף', text: 'ההדרכה טובה ל-24 חודשים. עבר הזמן? מחדשים לפני שעולים.' },
  ],
  question: { text: 'הגעתם לפיגום ואין עליו תג. מה עושים?', correct: 'נשארים למטה', wrong: ['עולים בזהירות', 'תולים תג ישן'], explanation: 'בלי תג ירוק וחתום לא יודעים אם הפיגום בטוח.' },
  takeaway: 'קודם בודקים, אחר כך עולים.',
};

const services = async () => ({ ...(await import('./writer')), ...(await import('./lessonProblems')), ...(await import('./prompts')) });

async function lessonWith(changes: Partial<WrittenLesson> = {}): Promise<WrittenLesson> {
  const { lessonFrom } = await services();
  return { ...lessonFrom(JSON.stringify(answer), 0), ...changes };
}

async function problemsOf(changes: Partial<WrittenLesson>): Promise<{ keys: string[]; publishable: boolean }> {
  const { isPublishable, lessonProblems, lessonSource } = await services();
  const problems = lessonProblems(await lessonWith(changes), lessonSource(input));
  return { keys: problems.map((problem) => problem.key), publishable: isPublishable(problems) };
}

interface Call {
  model: string;
  thinkingLevel?: string;
  prompt: string;
}

type Reply = { json: unknown } | { text: string; finishReason?: string } | { status: number };

function stubGemini(replies: Reply[]): Call[] {
  const calls: Call[] = [];
  for (const method of ['warn', 'error'] as const) mock.method(console, method, () => undefined);
  mock.method(globalThis, 'fetch', async (url: unknown, init?: { body?: unknown }) => {
    const sent = JSON.parse(String(init?.body));
    const reply = replies[Math.min(calls.length, replies.length - 1)];
    calls.push({ model: /models\/([^:]+):/.exec(String(url))?.[1] ?? '', thinkingLevel: sent.generationConfig.thinkingConfig?.thinkingLevel, prompt: sent.contents[0].parts[0].text });
    if ('status' in reply) return new Response('no', { status: reply.status });
    const text = 'json' in reply ? JSON.stringify(reply.json) : reply.text;
    const finishReason = ('finishReason' in reply && reply.finishReason) || 'STOP';
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason }], usageMetadata: { promptTokenCount: 1000 } }), { status: 200 });
  });
  return calls;
}

test('a written lesson becomes the station settings the client expects, with the right answer where it was asked for', async () => {
  const { lessonFrom } = await services();
  const { lessonSettings } = await import('./types');
  for (const place of [0, 1, 2]) {
    const { question } = lessonFrom(JSON.stringify(answer), place);
    assert.equal(question.correct, place);
    assert.equal(question.answers[place], 'נשארים למטה');
    assert.equal(question.answers.length, 3);
  }
  const settings = lessonSettings(await lessonWith(), 'chat', '');
  assert.deepEqual(Object.keys(settings).sort(), ['characterImage', 'characterName', 'characterRole', 'intro', 'points', 'question', 'style', 'takeaway', 'title']);
  assert.deepEqual(Object.keys(settings.points[0]), ['title', 'text']);
  assert.deepEqual([settings.style, settings.characterName, settings.characterRole, settings.characterImage], ['chat', 'רונית', 'מדריכת בטיחות', '']);
});

test('a good lesson has no problems, and a small overflow is reported but does not block it', async () => {
  assert.deepEqual(await problemsOf({}), { keys: [], publishable: true });
  assert.deepEqual(await problemsOf({ takeaway: `${'א'.repeat(94)}.` }), { keys: ['takeaway too long'], publishable: true });
  assert.deepEqual(await problemsOf({ takeaway: `${'א'.repeat(140)}.` }), { keys: ['takeaway far too long'], publishable: false });
});

test('a lesson with a missing, cut or misshapen part is blocked', async () => {
  const { points, question } = await lessonWith();
  assert.deepEqual(await problemsOf({ intro: '' }), { keys: ['intro empty'], publishable: false });
  assert.deepEqual(await problemsOf({ takeaway: 'קודם בודקים ואז' }), { keys: ['takeaway cut'], publishable: false });
  assert.equal((await problemsOf({ points: points.slice(0, 1) })).publishable, false);
  assert.ok((await problemsOf({ question: { ...question, answers: question.answers.slice(0, 2) } })).keys.includes('answers count'));
  assert.ok((await problemsOf({ question: { ...question, answers: ['נשארים למטה', 'נשארים למטה!', 'עולים'] } })).keys.includes('answers repeat'));
  assert.ok((await problemsOf({ question: { ...question, correct: 5 } })).keys.includes('correct answer'));
});

test('a lesson never repeats a test question or gives its answer word for word', async () => {
  const { points, question } = await lessonWith();
  const copied = await problemsOf({ question: { ...question, text: TEST_QUESTION } });
  assert.deepEqual([copied.keys, copied.publishable], [[`quotes ${TEST_QUESTION}`], false]);
  const given = await problemsOf({ points: [points[0], { ...points[1], text: `חסר חלק? ${TEST_ANSWER}.` }, points[2]] });
  assert.deepEqual([given.keys, given.publishable], [[`answers ${TEST_ANSWER}`], false]);
});

test('every point stands on a sentence of the passages, and a number from nowhere is reported', async () => {
  const lesson = await lessonWith();
  const invented = await problemsOf({ proofs: [lesson.proofs[0], 'צריך להביא קפה למנהל בכל בוקר מחדש', lesson.proofs[2]] });
  assert.deepEqual([invented.keys, invented.publishable], [['proof 2'], false]);
  const { keys } = await problemsOf({ takeaway: 'בודקים כל 90 יום.' });
  assert.deepEqual(keys, ['number 90']);
  const wrongAnswer = await problemsOf({ question: { ...lesson.question, answers: ['נשארים למטה', 'מחכים 17 דקות', 'עולים'] } });
  assert.deepEqual(wrongAnswer.keys, []);
});

test('the writer sees the cited passages and the test questions, never the test answers', async () => {
  const { checkPrompt, writePrompt } = await services();
  const { lessonInputOf } = await import('./openingLesson');
  const built = lessonInputOf({ topics: ['פיגומים'], settings: { language: 'he' } as never, drafts, evidence }, input.person);
  assert.ok(built);
  assert.deepEqual(built, { ...input, passages: [evidence[0]] });
  const prompt = writePrompt(built, ['the intro is empty']);
  for (const shown of [PASSAGE, TEST_QUESTION, 'in Hebrew', 'A woman of about 40', 'the intro is empty']) assert.ok(prompt.includes(shown), shown);
  for (const hidden of [TEST_ANSWER, 'נוהל חנייה']) assert.ok(!prompt.includes(hidden), hidden);
  assert.match(writePrompt({ ...input, language: 'en' }), /Speak to the workers as "you"/);
  const check = checkPrompt(input, await lessonWith());
  for (const shown of [PASSAGE, 'רונית', 'התג הירוק', TEST_QUESTION]) assert.ok(check.includes(shown), shown);
});

test('an activity without source passages gets no lesson input', async () => {
  const { lessonInputOf } = await import('./openingLesson');
  const settings = { language: 'he' } as never;
  assert.equal(lessonInputOf({ topics: [], settings, drafts: [], evidence }, input.person), null);
  assert.equal(lessonInputOf({ topics: [], settings, drafts: [{ ...drafts[0], stations: [draft('feedback', { items: [] }, [])] }], evidence }, input.person), null);
});

test('the test points cover every kind of station that asks something', async () => {
  const { testPointsOf } = await import('./testPoints');
  const stations = [
    draft('trueFalse', { statements: [{ text: 'היגד', isTrue: true }] }),
    draft('ballGame', { questions: [{ text: 'צבע התג?', correct: 'ירוק', wrong: [] }] }),
    draft('riddle', { clue: 'רמז', answer: 'רתמה' }),
    draft('enteringText', { fields: [{ statement: 'השלימו', rightAnswer: 'מעקה' }] }),
    draft('order', { rounds: [{ title: 'סדר', cards: ['א', 'ב'] }] }),
    draft('text', { content: 'הסבר' }),
  ];
  assert.deepEqual(testPointsOf([{ ...drafts[0], stations }]).map(({ text, answer: right }) => [text, right]), [['היגד', ''], ['צבע התג?', 'ירוק'], ['רמז', 'רתמה'], ['השלימו', 'מעקה'], ['סדר', '']]);
});

test('a lesson is written on the learning model, and a failed check is named in the next attempt', async () => {
  const { writeLesson } = await services();
  const { AGENT_MODEL, LEARNING_MODEL } = await import('../aiAgent/gemini');
  const calls = stubGemini([{ json: { ...answer, intro: '' } }, { json: answer }]);
  const { lesson, costUsd, problems } = await writeLesson(input, 1);
  assert.equal(lesson?.intro, answer.intro);
  assert.deepEqual(problems, []);
  assert.ok(costUsd > 0);
  assert.deepEqual(calls.map((call) => call.model), [LEARNING_MODEL, LEARNING_MODEL]);
  assert.match(calls[1].prompt, /the intro is empty/);
  mock.restoreAll();
  const strong = stubGemini([{ json: { ...answer, intro: '' } }]);
  const failed = await writeLesson(input, 1);
  assert.equal(failed.lesson, null);
  assert.deepEqual(failed.problems, ['the intro is empty']);
  assert.deepEqual(strong.map((call) => [call.model, call.thinkingLevel]), [[LEARNING_MODEL, undefined], [LEARNING_MODEL, undefined], [AGENT_MODEL, 'low']]);
});

test('a lesson that only runs a little long is used after two attempts', async () => {
  const { writeLesson } = await services();
  const long = { ...answer, takeaway: `${'א'.repeat(94)}.` };
  const calls = stubGemini([{ json: long }]);
  const { lesson, problems } = await writeLesson(input, 0);
  assert.equal(lesson?.takeaway, long.takeaway);
  assert.equal(calls.length, 2);
  assert.equal(problems.length, 1);
});

test('writing stops on a refused request, and never starts another attempt when the time is over', async () => {
  const { writeLesson } = await services();
  const refused = stubGemini([{ status: 402 }]);
  assert.equal((await writeLesson(input, 0)).lesson, null);
  assert.equal(refused.length, 1);
  mock.restoreAll();
  const slow = stubGemini([{ text: 'not json' }]);
  let clock = 0;
  assert.equal((await writeLesson(input, 0, () => (clock += 100_000))).lesson, null);
  assert.equal(slow.length, 1);
  mock.restoreAll();
  const cut = stubGemini([{ text: '{', finishReason: 'MAX_TOKENS' }, { json: answer }]);
  const recovered = await writeLesson(input, 0);
  assert.ok(recovered.lesson);
  assert.equal(cut.length, 2);
});

test('the strong editor fixes only what is wrong, and a fix that breaks a rule is dropped', async () => {
  const { checkLesson } = await services();
  const { AGENT_MODEL } = await import('../aiAgent/gemini');
  const written = await lessonWith();
  const calls = stubGemini([{ json: { fixes: [
    { part: 'role', problem: 'מין', text: 'ממונת בטיחות' },
    { part: 'point', index: 2, problem: 'לשון יחיד', title: 'מעקה שלם', text: 'חסר חלק? נשארים למטה ומודיעים.' },
    { part: 'point', index: 9, problem: 'אין כזה', text: 'טקסט.' },
    { part: 'takeaway', problem: 'ארוך', text: `${'א'.repeat(200)}.` },
    { part: 'question', problem: 'חוזר על המבחן', text: TEST_QUESTION, answers: ['א', 'ב', 'ג'], correctIndex: 0, explanation: 'כי כך.' },
  ] } }]);
  const { lesson, fixed, completed } = await checkLesson(input, written);
  assert.equal(completed, true);
  assert.deepEqual([calls[0].model, calls[0].thinkingLevel, calls.length], [AGENT_MODEL, 'low', 1]);
  assert.deepEqual(fixed, ['role: מין', 'point 2: לשון יחיד']);
  assert.equal(lesson.character.role, 'ממונת בטיחות');
  assert.equal(lesson.points[1].text, 'חסר חלק? נשארים למטה ומודיעים.');
  assert.deepEqual([lesson.takeaway, lesson.question], [written.takeaway, written.question]);
});

test('a check that fails or cannot be read leaves the lesson as written', async () => {
  const { checkLesson } = await services();
  const written = await lessonWith();
  for (const reply of [{ status: 400 }, { text: 'not json' }, { json: { fixes: 'none' } }, { text: '{', finishReason: 'MAX_TOKENS' }] as Reply[]) {
    mock.restoreAll();
    stubGemini([reply]);
    const { lesson, completed, costUsd } = await checkLesson(input, written);
    assert.deepEqual([lesson, completed], [written, false]);
    assert.equal(costUsd > 0, !('status' in reply));
  }
});

test('the character is drawn upright, and a failed drawing leaves the image empty', async () => {
  const { portraitPrompt } = await services();
  const { drawPortrait } = await import('./portrait');
  const { character } = await lessonWith();
  const prompt = portraitPrompt(character);
  for (const rule of [character.look, 'one person', 'invented', 'Chest-up', 'inside the frame', 'cream background', 'No text, letters']) assert.ok(prompt.includes(rule), rule);
  assert.ok(!prompt.includes(character.name));
  mock.method(console, 'error', () => undefined);
  const image = { bytes: Buffer.from('x'), mimeType: 'image/png', costUsd: 0.05 };
  const drawn: unknown[] = [];
  const draw = async (...args: unknown[]) => { drawn.push(args[1]); return image; };
  assert.deepEqual(await drawPortrait(character, draw, async () => 'https://cdn/c.png'), { url: 'https://cdn/c.png', costUsd: 0.05 });
  assert.deepEqual(drawn, [{ aspectRatio: '3:4', attempts: 2 }]);
  assert.deepEqual(await drawPortrait(character, async () => { throw new Error('no image'); }, async () => ''), { url: '', costUsd: 0 });
  assert.deepEqual(await drawPortrait(character, draw, async () => { throw new Error('no storage'); }), { url: '', costUsd: 0.05 });
});

test('the lesson goes first and everything that points at a station moves with it, and back when it is removed', async () => {
  const { withoutItem, withStationFirst } = await import('./placement');
  const [a, b, lesson] = [new Types.ObjectId(), new Types.ObjectId(), new Types.ObjectId()];
  const popup = (point: 'afterLogin' | 'beforeItem', itemIndex?: number) => ({ title: 't', contentType: 'text' as const, enabled: true, trigger: { point, ...(itemIndex !== undefined && { itemIndex }) } });
  const module = {
    items: [{ type: 'game' as const, ref: a }, { type: 'station' as const, ref: b }],
    popups: [popup('afterLogin'), popup('beforeItem', 1)],
    groupOrders: { red: [1, 0] },
    routes: [{ name: 'r', order: [0, 1] }],
  };
  const placed = withStationFirst(module, lesson);
  assert.deepEqual((placed['module.items'] as { ref: Types.ObjectId }[]).map((item) => item.ref), [lesson, a, b]);
  assert.deepEqual(placed['module.popups'], [popup('afterLogin'), popup('beforeItem', 2)]);
  assert.deepEqual(placed['module.groupOrders'], { red: [0, 2, 1] });
  assert.deepEqual(placed['module.routes'], [{ name: 'r', order: [0, 1, 2] }]);
  const back = withoutItem({ items: placed['module.items'] as never, popups: [...placed['module.popups'] as never[], popup('beforeItem', 0)], groupOrders: placed['module.groupOrders'] as never, routes: placed['module.routes'] as never }, 0);
  assert.deepEqual(back, { 'module.items': module.items, 'module.popups': module.popups, 'module.groupOrders': module.groupOrders, 'module.routes': module.routes });
  assert.deepEqual(Object.keys(withStationFirst({ items: [] }, lesson)), ['module.items']);
});

test('the character and the place of the right answer vary between lessons', async () => {
  const { pickVariety } = await services();
  const picks = [0, 0.4, 0.99].map((roll) => pickVariety(() => roll));
  assert.deepEqual(picks.map((pick) => pick.correctAt), [0, 1, 2]);
  assert.equal(new Set(picks.map((pick) => pick.person)).size, 3);
});
