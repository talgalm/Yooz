import test from 'node:test';
import assert from 'node:assert/strict';
import { LANGUAGES } from '../../utils/languages';
import type { Lesson, RetestKind, RetestStation } from './types';
import type { WrittenPackage } from './packageReview';

process.env.GEMINI_API_KEY = 'offline-test-key';
process.env.OPENAI_API_KEY = '';

const TOPIC = 'נעילת מכונות';
const base = { topic: TOPIC, sourceIds: ['D1'] };

const question = (n: number) => ({ ...base, text: `מה עושים בשלב מספר ${n}?`, answers: [`נועלים ${n}`, `ממשיכים ${n}`, `מחכים ${n}`, `יוצאים ${n}`], correctIndex: 0, explanation: `בשלב ${n} נועלים.` });
const statement = (n: number, isTrue: boolean) => ({ ...base, text: `עובד מספר ${n} נעל את המכונה.`, isTrue });
const throwing = (n: number) => ({ ...base, text: `מה תולים בשלב ${n}?`, correct: `תגית ${n}`, wrong: [`קסדה ${n}`, `חבל ${n}`, `דגל ${n}`] });
const round = (n: number) => ({ ...base, title: `סדרו את השלבים ${n}`, cards: ['לעצור', 'לנתק', 'לנעול'] });

const STATIONS: Record<RetestKind, () => RetestStation> = {
  trivia: () => ({ kind: 'trivia', title: 'שאלות', content: { questions: [1, 2, 3].map(question) } }),
  trueFalse: () => ({ kind: 'trueFalse', title: 'נכון או לא', content: { statements: [statement(1, true), statement(2, true), statement(3, true), statement(4, false)] } }),
  ballGame: () => ({ kind: 'ballGame', title: 'כדורים', content: { questions: [1, 2, 3].map(throwing) } }),
  order: () => ({ kind: 'order', title: 'סדר', content: { rounds: [round(1)] } }),
  riddle: () => ({ kind: 'riddle', title: 'חידה', content: { ...base, clue: 'אני שומר על המכונה כבויה', answer: 'מנעול', successMessage: 'נכון מאוד' } }),
};
const ALL_KINDS = Object.keys(STATIONS) as RetestKind[];

const lesson: Lesson = {
  title: 'נעילה לפני טיפול',
  text: 'לפני כל טיפול במכונה עוצרים אותה, מנתקים את החשמל ונועלים במנעול אישי. '.repeat(5).trim(),
  keyPoints: ['עוצרים', 'נועלים'],
  sources: [{ documentId: 'd1', title: 'נוהל נעילה' }],
  media: [{ kind: 'image', url: 'https://example.com/lock.png' }],
};

function packageOf(kinds: RetestKind[], extra: Partial<WrittenPackage> = {}): WrittenPackage {
  return { topics: [TOPIC], passages: [{ id: 'D1', title: 'נוהל נעילה', text: 'עוצרים, מנתקים ונועלים.' }], lesson, stations: kinds.map((kind) => STATIONS[kind]()), seenTexts: ['מי נועל את המכונה?'], maxWords: 150, language: 'he', ...extra };
}

const itemsOf = (station: RetestStation, list: string) => station.content[list] as Record<string, unknown>[];
const without = (item: object, ...keys: string[]) => Object.fromEntries(Object.entries(item).filter(([key]) => !keys.includes(key)));
const withIndex = (index: number, item: object) => ({ index, problem: 'x', ...without(item, 'topic', 'sourceIds') });

test('a fix of every retest kind reaches its item and leaves the topic, the sources and the counts alone', async () => {
  const { applyReview } = await import('./packageReview');
  const content = packageOf(ALL_KINDS);
  const reviewed = applyReview(content, {
    lesson: { changed: false },
    trivia: [withIndex(2, { ...question(2), answers: ['מחכים', 'נועלים', 'רצים', 'ישנים'], correctIndex: 1, explanation: 'קודם נועלים.' })],
    trueFalse: [withIndex(4, { ...statement(4, false), text: 'עובד מספר 4 דילג על הנעילה.' })],
    ballGame: [withIndex(3, { ...throwing(3), correct: 'תגית אזהרה' })],
    order: [withIndex(1, { ...round(1), cards: ['לעצור', 'לנעול', 'לנתק'] })],
    riddle: [withIndex(1, { ...STATIONS.riddle().content, clue: 'אני שומר שאיש לא ידליק את המכונה' })],
  });
  assert.equal(reviewed.itemsFixed, 5);
  assert.equal(reviewed.lessonFixed, false);
  const [trivia, trueFalse, ballGame, order, riddle] = reviewed.stations;
  assert.deepEqual(itemsOf(trivia, 'questions')[1], { ...base, text: question(2).text, answers: ['מחכים', 'נועלים', 'רצים', 'ישנים'], correctIndex: 1, explanation: 'קודם נועלים.' });
  assert.equal(itemsOf(trueFalse, 'statements')[3].text, 'עובד מספר 4 דילג על הנעילה.');
  assert.equal(itemsOf(ballGame, 'questions')[2].correct, 'תגית אזהרה');
  assert.deepEqual(itemsOf(order, 'rounds')[0].cards, ['לעצור', 'לנעול', 'לנתק']);
  assert.equal(riddle.content.clue, 'אני שומר שאיש לא ידליק את המכונה');
  assert.equal(riddle.content.topic, TOPIC);
  assert.deepEqual(content, packageOf(ALL_KINDS));
  reviewed.stations.forEach((station, i) => {
    assert.equal(station.title, content.stations[i].title);
    assert.deepEqual(Object.keys(station.content), Object.keys(content.stations[i].content));
  });
  assert.deepEqual([itemsOf(trivia, 'questions').length, itemsOf(trueFalse, 'statements').length, itemsOf(ballGame, 'questions').length], [3, 4, 3]);
});

test('items are numbered per kind across stations, so a second station of the same kind gets its own fix', async () => {
  const { applyReview, reviewPrompt } = await import('./packageReview');
  const second: RetestStation = { kind: 'trivia', title: 'עוד שאלות', content: { questions: [4, 5, 6].map(question) } };
  const content = packageOf(['trivia', 'trueFalse'], { stations: [STATIONS.trivia(), STATIONS.trueFalse(), second] });
  assert.match(reviewPrompt(content), /MCQ 5: מה עושים בשלב מספר 5\?/);
  const reviewed = applyReview(content, { trivia: [withIndex(5, { ...question(5), text: 'מה הפעולה הבאה בשלב 5?' })], trueFalse: [] });
  assert.deepEqual(reviewed.stations[0], content.stations[0]);
  assert.equal(itemsOf(reviewed.stations[2], 'questions')[1].text, 'מה הפעולה הבאה בשלב 5?');
});

test('a fix that breaks the station keeps the original item, and a good fix beside it still counts', async () => {
  const { applyReview } = await import('./packageReview');
  const bad: [RetestKind, object][] = [
    ['trivia', withIndex(1, { ...question(1), answers: ['א', 'ב', 'ג'] })],
    ['trivia', withIndex(1, { ...question(1), answers: ['א', 'ב', 'ג', 'ג'] })],
    ['trivia', withIndex(1, { ...question(1), correctIndex: 4 })],
    ['trivia', withIndex(1, { ...question(1), text: 'מי נועל את המכונה?' })],
    ['trivia', withIndex(1, { ...question(1), text: question(2).text })],
    ['trivia', withIndex(1, { ...question(1), explanation: '' })],
    ['trivia', withIndex(9, question(9))],
    ['trivia', withIndex(1, { ...question(1), explanation: 'מתקשרים למד' })],
    ['trueFalse', withIndex(1, { ...statement(1, true), text: 'עובד נעל את המכונה מרחוק של 5 מ' })],
    ['trueFalse', withIndex(4, { ...statement(4, false), isTrue: 'false' })],
    ['trueFalse', withIndex(4, { ...statement(4, false), isTrue: true })],
    ['ballGame', withIndex(1, { ...throwing(1), correct: 'תשובה ארוכה מדי בשביל כדור קטן' })],
    ['ballGame', withIndex(1, { ...throwing(1), text: question(1).text })],
    ['order', withIndex(1, { ...round(1), cards: ['לעצור', 'לנתק', 'לנעול', 'לתלות שלט'] })],
    ['riddle', withIndex(1, { ...STATIONS.riddle().content, clue: 'אני מנעול על המכונה' })],
  ];
  for (const [kind, fix] of bad) {
    const content = packageOf(ALL_KINDS);
    const reviewed = applyReview(content, { [kind]: [fix] });
    assert.deepEqual(reviewed.stations, content.stations, JSON.stringify(fix));
    assert.equal(reviewed.itemsFixed, 0);
  }
  const mixed = applyReview(packageOf(['trivia']), { trivia: [bad[0][1], withIndex(3, { ...question(3), text: 'מה עושים אחרי שלב 3?' })] });
  assert.equal(mixed.itemsFixed, 1);
  assert.equal(itemsOf(mixed.stations[0], 'questions')[0].text, question(1).text);
});

test('two corrected marks that only fit together are both taken, whatever their order', async () => {
  const { applyReview } = await import('./packageReview');
  const reviewed = applyReview(packageOf(['trueFalse']), { trueFalse: [withIndex(4, statement(4, true)), withIndex(1, statement(1, false))] });
  assert.equal(reviewed.itemsFixed, 2);
  assert.deepEqual(itemsOf(reviewed.stations[0], 'statements').map((s) => s.isTrue), [false, true, true, true]);
});

test('an item returned as it was is not a fix, and an order round written from the lesson can still be fixed', async () => {
  const { applyReview } = await import('./packageReview');
  assert.equal(applyReview(packageOf(['trivia']), { trivia: [withIndex(1, question(1))] }).itemsFixed, 0);
  const fromLesson: RetestStation = { kind: 'order', title: 'סדר', content: { rounds: [{ ...round(1), sourceIds: ['L1'] }] } };
  const reviewed = applyReview(packageOf([], { stations: [fromLesson] }), { order: [withIndex(1, { ...round(1), title: 'סדרו את שלבי הנעילה' })] });
  assert.deepEqual(itemsOf(reviewed.stations[0], 'rounds')[0], { ...round(1), title: 'סדרו את שלבי הנעילה', sourceIds: ['L1'] });
});

test('a corrected lesson keeps its sources and media, and one that lost its text or a key point is refused', async () => {
  const { applyReview } = await import('./packageReview');
  const fix = { changed: true, problem: 'x', title: lesson.title, text: lesson.text.replace('מנתקים', 'מכבים'), keyPoints: ['עוצרים', 'נועלים'] };
  const fixed = applyReview(packageOf(['trivia']), { lesson: fix, trivia: [] });
  assert.equal(fixed.lessonFixed, true);
  assert.deepEqual(fixed.lesson, { ...lesson, text: fix.text });
  for (const bad of [{ ...fix, changed: false }, { ...fix, text: 'קצר מדי.' }, { ...fix, text: `${fix.text} חייגו למד` }, { ...fix, text: `${lesson.text} `.repeat(4) }, { ...fix, keyPoints: ['עוצרים'] }, null]) {
    const refused = applyReview(packageOf(['trivia']), { lesson: bad, trivia: [] });
    assert.equal(refused.lessonFixed, false);
    assert.deepEqual(refused.lesson, lesson);
  }
});

test('the check is asked in the language of the content, only about the kinds it has, with or without a lesson', async () => {
  const { reviewPrompt, reviewSchema } = await import('./packageReview');
  for (const { code, name } of LANGUAGES) {
    const prompt = reviewPrompt(packageOf(ALL_KINDS, { language: code }));
    assert.ok(prompt.includes(`Write in natural ${name}`), code);
    assert.ok(prompt.includes('with the gershayim sign, as in מנכ״ל'), code);
    for (const label of ['LESSON TEXT', 'MCQ 3', 'TRUE/FALSE 4 ', 'BALL GAME 3', 'ORDER 1', 'RIDDLE 1']) assert.ok(prompt.includes(label), label);
  }
  const quiz = packageOf(['ballGame'], { lesson: null });
  const prompt = reviewPrompt(quiz);
  assert.doesNotMatch(prompt, /LESSON|the lesson|MCQ|TRUE\/FALSE/);
  assert.deepEqual(reviewSchema(quiz).required, ['ballGame']);
  assert.deepEqual(reviewSchema(packageOf(['trivia', 'riddle'])).required, ['lesson', 'trivia', 'riddle']);
});

test('a check that fails, is cut or returns junk leaves the content as written and still bills what it cost', async () => {
  const { reviewNote, reviewPackage } = await import('./packageReview');
  const content = packageOf(['trivia']);
  const answerWith = (text: string, finishReason = 'STOP') => async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] }, finishReason }], usageMetadata: { promptTokenCount: 1000, candidatesTokenCount: 0 } }), { status: 200 });
  const replies: [string, () => Promise<Response>, boolean][] = [
    ['out of credit', async () => new Response('{}', { status: 402 }), false],
    ['cut', answerWith('{"trivia": [', 'MAX_TOKENS'), true],
    ['not json', answerWith('sorry'), true],
    ['no list', answerWith('{"lesson": {"changed": true}}'), true],
  ];
  for (const [name, reply, billed] of replies) {
    let spent = 0;
    globalThis.fetch = reply as typeof fetch;
    const reviewed = await reviewPackage(content, { add: (usd) => { spent += usd; } });
    assert.deepEqual(reviewed, { lesson: content.lesson, stations: content.stations, completed: false, lessonFixed: false, itemsFixed: 0, roundsRemoved: 0, unordered: [] }, name);
    assert.equal(spent > 0, billed, name);
    assert.match(reviewNote(reviewed), /לא הושלמה/);
  }
});

test('a fix that a reader of the lesson answers differently goes back to the item as it was written', async () => {
  const { reviewPackage } = await import('./packageReview');
  const content = packageOf(['trivia', 'trueFalse', 'riddle']);
  const fixes = {
    lesson: { changed: false },
    trivia: [withIndex(1, { ...question(1), text: 'מה עושים קודם?' }), withIndex(2, { ...question(2), text: 'מה עושים אחר כך?' })],
    trueFalse: [],
    riddle: [withIndex(1, { ...STATIONS.riddle().content, clue: 'אני שומר שאיש לא ידליק את המכונה' })],
  };
  const review = (...readerAnswers: unknown[]) => {
    const replies = [fixes, ...readerAnswers];
    const prompts: string[] = [];
    globalThis.fetch = (async (_url: unknown, init?: { body?: unknown }) => {
      prompts.push(String(JSON.parse(String(init?.body)).contents[0].parts[0].text));
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(replies[prompts.length - 1]) }] }, finishReason: 'STOP' }] }), { status: 200 });
    }) as typeof fetch;
    return reviewPackage(content, { add: () => undefined }).then((reviewed) => ({ reviewed, prompts }));
  };

  const { reviewed, prompts } = await review({ answers: [[1], [1, 3], [0]] });
  assert.equal(prompts.length, 2);
  assert.ok(prompts[1].includes(lesson.text) && prompts[1].includes('מה עושים אחר כך?'));
  assert.deepEqual(itemsOf(reviewed.stations[0], 'questions').map((q) => q.text), ['מה עושים קודם?', question(2).text, question(3).text]);
  assert.equal(reviewed.stations[2].content.clue, 'אני שומר שאיש לא ידליק את המכונה');
  assert.equal(reviewed.itemsFixed, 2);

  assert.equal((await review({ answers: [[1], [1], [1]] })).reviewed.itemsFixed, 3);
  assert.equal((await review('junk')).reviewed.itemsFixed, 3);
});

test('when an item cannot go back beside the other fixes, its whole station returns as written', async () => {
  const { withoutFailedFixes } = await import('./packageReview');
  const content = packageOf(['trueFalse']);
  const marked = (marks: boolean[]): RetestStation => ({ ...content.stations[0], content: { statements: marks.map((isTrue, i) => statement(i + 1, isTrue)) } });
  globalThis.fetch = (async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: '{"answers": [[1], [1], [1], [1]]}' }] }, finishReason: 'STOP' }] }), { status: 200 })) as typeof fetch;
  const reviewed = await withoutFailedFixes(content, { lesson, stations: [marked([false, true, true, true])], completed: true, lessonFixed: false, itemsFixed: 2, roundsRemoved: 0, unordered: [] }, { add: () => undefined });
  assert.deepEqual(reviewed.stations, content.stations);
  assert.equal(reviewed.itemsFixed, 0);
});

test('the log says what the check fixed, and nothing when it fixed nothing', async () => {
  const { reviewNote } = await import('./packageReview');
  const reviewed = { lesson, stations: [], completed: true, lessonFixed: false, itemsFixed: 0, roundsRemoved: 0, unordered: [] };
  assert.equal(reviewNote(reviewed), '');
  assert.equal(reviewNote({ ...reviewed, itemsFixed: 1 }), 'בדיקת התוכן עם AI תיקנה פריט אחד');
  assert.equal(reviewNote({ ...reviewed, lessonFixed: true, itemsFixed: 3 }), 'בדיקת התוכן עם AI תיקנה את קטע הלימוד ועוד 3 פריטים');
  assert.equal(reviewNote({ ...reviewed, roundsRemoved: 1 }), 'בדיקת התוכן עם AI הסירה סבב סידור אחד בלי סדר אמיתי');
  assert.equal(reviewNote({ ...reviewed, itemsFixed: 2, roundsRemoved: 2 }), 'בדיקת התוכן עם AI תיקנה 2 פריטים, והסירה 2 סבבי סידור בלי סדר אמיתי');
});

test('the check is told about the mistakes seen before, only those that fit the package', async () => {
  const { reviewPrompt, reviewSchema } = await import('./packageReview');
  const full = reviewPrompt(packageOf(ALL_KINDS));
  for (const told of [/Two right answers/, /A rule that lost its condition/, /that the lesson never gives/, /Hebrew that a worker stumbles on/, /false order[\s\S]*in noOrder/]) assert.match(full, told);
  assert.doesNotMatch(full, /The same fact asked twice/);
  const quiz = reviewPrompt(packageOf(['trueFalse'], { lesson: null, language: 'en' }));
  assert.doesNotMatch(quiz, /Two right answers|noOrder|that the lesson never gives|Hebrew that a worker/);
  assert.match(quiz, /A statement that claims nothing/);
  assert.ok((reviewSchema(packageOf(['order'])).required as string[]).includes('noOrder'));
  assert.ok(!(reviewSchema(packageOf(['trivia'])).required as string[]).includes('noOrder'));
});

test('ordering rounds without a real order are taken out, and a station left with none is reported for replacing', async () => {
  const { withoutFalseOrder } = await import('./packageReview');
  const two: RetestStation = { kind: 'order', title: 'שני סבבים', content: { rounds: [round(1), round(2)] } };
  const one: RetestStation = { kind: 'order', title: 'סבב אחד', content: { rounds: [round(3)] } };
  const reviewed = { lesson, stations: [two, STATIONS.trivia(), one], completed: true, lessonFixed: false, itemsFixed: 0, roundsRemoved: 0, unordered: [] };
  const checked = withoutFalseOrder(reviewed, [1, 3, 3, 9, 'x']);
  assert.deepEqual(checked.stations, [{ ...two, content: { rounds: [round(2)] } }, STATIONS.trivia(), one]);
  assert.deepEqual([checked.roundsRemoved, checked.unordered], [1, [2]]);
  for (const none of [undefined, null, 'none', []]) assert.deepEqual(withoutFalseOrder(reviewed, none), reviewed);
});

test('a station without a real order is replaced, and when that fails it goes only if another station is left', async () => {
  const { replaceUnordered } = await import('./packageReview');
  const [order, trivia] = [STATIONS.order(), STATIONS.trivia()];
  const seen: RetestStation[][] = [];
  const replaced = await replaceUnordered({ stations: [order, trivia], unordered: [0] }, async (others) => {
    seen.push(others);
    return STATIONS.trueFalse();
  });
  assert.deepEqual(replaced, [STATIONS.trueFalse(), trivia]);
  assert.deepEqual(seen, [[trivia]]);
  const refuse = async () => { throw new Error('offline'); };
  assert.deepEqual(await replaceUnordered({ stations: [order, trivia], unordered: [0] }, refuse), [trivia]);
  assert.deepEqual(await replaceUnordered({ stations: [order], unordered: [0] }, refuse), [order]);
  assert.deepEqual(await replaceUnordered({ stations: [order, order], unordered: [0, 1] }, refuse), [order]);
});
